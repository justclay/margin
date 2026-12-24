import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { canvasText } from "@/lib/canvas/html";
import { domainIsAllowed, normalizeCanvasDomain } from "@/lib/canvas/domains";
import { convertCanvasRubric } from "@/lib/canvas/rubric";
import { getDb } from "@/lib/db";
import { assignments, classes, criteria, rubrics, submissions } from "@/lib/db/schema";
import { prepareCanvasHandIn, type PreparedHandIn } from "@/lib/extension/intake";
import type { PullRequest, PullSubmission } from "@/lib/extension/schema";
import { validateRubricPayload } from "@/lib/rubric/schema";
import { removeUpload } from "@/lib/storage";
import { touchStack } from "@/lib/stack/store";

export type PullCounts = {
  imported: number;
  updated: number;
  skippedSignedOff: number;
  flagged: number;
  total: number;
};

export type PullResult = {
  stackId: string;
  stackUrl: string;
  created: boolean;
  catchUp: boolean;
  counts: PullCounts;
};

export async function pullCanvasStack(input: {
  payload: PullRequest;
  userId: string;
  canvasDomains: string[];
  origin: string;
}): Promise<
  { ok: true; result: PullResult } | { ok: false; error: string; status: number }
> {
  const domain = normalizeCanvasDomain(input.payload.canvasDomain);
  if (!domainIsAllowed(domain, input.canvasDomains)) {
    return {
      ok: false,
      error: "That Canvas site is not on the allowed list in Settings.",
      status: 403,
    };
  }

  const courseId = String(input.payload.course.id);
  const assignmentId = String(input.payload.assignment.id);
  const now = new Date();
  const classId = await upsertClass({
    domain,
    courseId,
    name: input.payload.course.name,
    term: input.payload.course.term ?? null,
    now,
  });

  const existing = await findStack(domain, assignmentId);
  const catchUp = Boolean(existing);
  const stackId =
    existing?.id ??
    (await createCanvasStack({
      classId,
      domain,
      courseId,
      assignmentId,
      payload: input.payload,
      userId: input.userId,
      now,
    }));

  if (existing) {
    await refreshStackMeta({
      stackId,
      classId,
      payload: input.payload,
      now,
    });
  }

  await attachCanvasRubric({
    stackId,
    domain,
    payload: input.payload,
    userId: input.userId,
  });

  const counts: PullCounts = {
    imported: 0,
    updated: 0,
    skippedSignedOff: 0,
    flagged: 0,
    total: input.payload.submissions.length,
  };

  for (const submission of input.payload.submissions) {
    const outcome = await upsertSubmission({
      stackId,
      submission,
      now,
    });
    if (outcome === "imported") counts.imported += 1;
    if (outcome === "updated") counts.updated += 1;
    if (outcome === "skippedSignedOff") counts.skippedSignedOff += 1;
  }

  const flaggedRows = await getDb()
    .select({ pullFlag: submissions.pullFlag })
    .from(submissions)
    .where(eq(submissions.assignmentId, stackId));
  counts.flagged = flaggedRows.filter((row) => Boolean(row.pullFlag)).length;

  await getDb()
    .update(assignments)
    .set({ lastPulledAt: now, updatedAt: now })
    .where(eq(assignments.id, stackId));
  await touchStack(stackId);

  return {
    ok: true,
    result: {
      stackId,
      stackUrl: `${input.origin.replace(/\/$/, "")}/stacks/${stackId}`,
      created: !catchUp,
      catchUp,
      counts,
    },
  };
}

async function upsertClass(input: {
  domain: string;
  courseId: string;
  name: string;
  term: string | null;
  now: Date;
}): Promise<string> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(classes)
    .where(
      and(
        eq(classes.canvasDomain, input.domain),
        eq(classes.canvasCourseId, input.courseId),
      ),
    )
    .limit(1);
  if (row) {
    await db
      .update(classes)
      .set({
        name: input.name,
        term: input.term,
        lastPulledAt: input.now,
      })
      .where(eq(classes.id, row.id));
    return row.id;
  }
  const id = randomUUID();
  await db.insert(classes).values({
    id,
    canvasDomain: input.domain,
    canvasCourseId: input.courseId,
    name: input.name,
    term: input.term,
    lastPulledAt: input.now,
  });
  return id;
}

async function findStack(domain: string, assignmentId: string) {
  const [row] = await getDb()
    .select()
    .from(assignments)
    .where(
      and(
        eq(assignments.canvasDomain, domain),
        eq(assignments.canvasAssignmentId, assignmentId),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function createCanvasStack(input: {
  classId: string;
  domain: string;
  courseId: string;
  assignmentId: string;
  payload: PullRequest;
  userId: string;
  now: Date;
}): Promise<string> {
  const id = randomUUID();
  const assignment = input.payload.assignment;
  await getDb()
    .insert(assignments)
    .values({
      id,
      classId: input.classId,
      canvasDomain: input.domain,
      canvasCourseId: input.courseId,
      canvasAssignmentId: input.assignmentId,
      title: assignment.title,
      prompt: canvasText(assignment.description) || null,
      pointsPossible: assignment.pointsPossible ?? assignment.points_possible ?? null,
      gradingType: assignment.gradingType ?? assignment.grading_type ?? null,
      postingPolicy: postingPolicy(assignment),
      canvasPostManually: assignment.post_manually ?? null,
      lastPulledAt: input.now,
      createdBy: input.userId,
      nameVeil: true,
    });
  return id;
}

async function refreshStackMeta(input: {
  stackId: string;
  classId: string;
  payload: PullRequest;
  now: Date;
}) {
  const assignment = input.payload.assignment;
  await getDb()
    .update(assignments)
    .set({
      classId: input.classId,
      title: assignment.title,
      prompt: canvasText(assignment.description) || null,
      pointsPossible: assignment.pointsPossible ?? assignment.points_possible ?? null,
      gradingType: assignment.gradingType ?? assignment.grading_type ?? null,
      postingPolicy: postingPolicy(assignment),
      canvasPostManually: assignment.post_manually ?? null,
      lastPulledAt: input.now,
      updatedAt: input.now,
    })
    .where(eq(assignments.id, input.stackId));
}

async function attachCanvasRubric(input: {
  stackId: string;
  domain: string;
  payload: PullRequest;
  userId: string;
}) {
  const converted = convertCanvasRubric(
    input.payload.rubric,
    input.payload.assignment.title,
  );
  if (!converted) return;
  const validated = validateRubricPayload({
    name: converted.name,
    criteria: converted.criteria,
  });
  if (!validated.ok) return;

  const db = getDb();
  const [stack] = await db
    .select()
    .from(assignments)
    .where(eq(assignments.id, input.stackId))
    .limit(1);
  if (!stack) return;

  if (stack.canvasRubricId) {
    await db
      .update(assignments)
      .set({
        canvasSourceRubricId: converted.canvasRubricId,
        updatedAt: new Date(),
      })
      .where(eq(assignments.id, stack.id));
    return;
  }

  const rubricId = randomUUID();
  await db.insert(rubrics).values({
    id: rubricId,
    name: validated.name,
    source: "canvas",
    scale: "points",
    status: "ready",
    isLocked: false,
    canvasDomain: input.domain,
    canvasRubricId: converted.canvasRubricId,
    createdBy: input.userId,
  });
  await db.insert(criteria).values(
    validated.criteria.map((criterion, index) => ({
      rubricId,
      name: criterion.name,
      points: criterion.points,
      levelDescriptions: criterion.levels,
      weight: criterion.weight,
      sortOrder: index,
      canvasCriterionId: converted.criteria[index]?.canvasCriterionId ?? null,
    })),
  );
  await db
    .update(assignments)
    .set({
      canvasRubricId: rubricId,
      canvasSourceRubricId: converted.canvasRubricId,
      updatedAt: new Date(),
    })
    .where(eq(assignments.id, stack.id));
}

async function upsertSubmission(input: {
  stackId: string;
  submission: PullSubmission;
  now: Date;
}): Promise<"imported" | "updated" | "skippedSignedOff" | "unchanged"> {
  const canvasUserId = String(input.submission.canvasUserId);
  const db = getDb();
  const [existing] = await db
    .select()
    .from(submissions)
    .where(
      and(
        eq(submissions.assignmentId, input.stackId),
        eq(submissions.canvasUserId, canvasUserId),
      ),
    )
    .limit(1);

  const submittedAt = parseWhen(
    input.submission.submittedAt ?? input.submission.submitted_at,
  );
  const attempt = input.submission.attempt ?? null;
  const signedOff = Boolean(existing?.signedOffAt) || existing?.status === "signed_off";
  const newer = existing ? isNewerTurnIn(existing, attempt, submittedAt) : false;

  if (existing && signedOff) {
    if (newer) {
      await db
        .update(submissions)
        .set({
          pullFlag: "signed_off_resubmission",
          pullFlagDetail:
            "Canvas has a newer turn-in. The signed-off essay and marks were left as they are.",
          secondLook: true,
          secondLookReason:
            "Canvas has a newer turn-in. Review it before changing the signed-off marks.",
          lastPulledAt: input.now,
          canvasSubmissionId:
            input.submission.canvasSubmissionId == null
              ? existing.canvasSubmissionId
              : String(input.submission.canvasSubmissionId),
          updatedAt: input.now,
        })
        .where(eq(submissions.id, existing.id));
    } else {
      await db
        .update(submissions)
        .set({ lastPulledAt: input.now })
        .where(eq(submissions.id, existing.id));
    }
    return "skippedSignedOff";
  }

  if (existing && !newer && (existing.essayText || existing.fileKey)) {
    await db
      .update(submissions)
      .set({
        studentName: input.submission.studentName,
        lastPulledAt: input.now,
        canvasAttempt: attempt ?? existing.canvasAttempt,
        canvasSubmittedAt: submittedAt ?? existing.canvasSubmittedAt,
      })
      .where(eq(submissions.id, existing.id));
    return "unchanged";
  }

  const prepared = await prepareCanvasHandIn(input.submission);
  if (existing) {
    if (existing.fileKey && existing.fileKey !== prepared.fileKey) {
      await removeUpload(existing.fileKey);
    }
    await db
      .update(submissions)
      .set({
        studentName: input.submission.studentName,
        canvasSubmissionId:
          input.submission.canvasSubmissionId == null
            ? existing.canvasSubmissionId
            : String(input.submission.canvasSubmissionId),
        canvasSubmittedAt: submittedAt,
        canvasAttempt: attempt,
        lastPulledAt: input.now,
        ...handInFields(prepared),
        overallNote: newer ? null : existing.overallNote,
        signedOffAt: null,
        updatedAt: input.now,
      })
      .where(eq(submissions.id, existing.id));
    return "updated";
  }

  await db.insert(submissions).values({
    id: randomUUID(),
    assignmentId: input.stackId,
    canvasUserId,
    canvasSubmissionId:
      input.submission.canvasSubmissionId == null
        ? null
        : String(input.submission.canvasSubmissionId),
    canvasSubmittedAt: submittedAt,
    canvasAttempt: attempt,
    lastPulledAt: input.now,
    studentName: input.submission.studentName,
    ...handInFields(prepared),
  });
  return "imported";
}

function handInFields(prepared: PreparedHandIn) {
  return {
    essayText: prepared.essayText,
    intake: prepared.intake,
    sourceType: prepared.sourceType,
    status: prepared.status,
    fairCopyState: prepared.fairCopyState,
    fileKey: prepared.fileKey,
    fileName: prepared.fileName,
    fileMime: prepared.fileMime,
    intakeNote: prepared.intakeNote,
    pullFlag: prepared.pullFlag,
    pullFlagDetail: prepared.pullFlagDetail,
    fairCopy: null,
    gradingError: null,
  };
}

function isNewerTurnIn(
  existing: typeof submissions.$inferSelect,
  attempt: number | null,
  submittedAt: Date | null,
): boolean {
  if (
    attempt != null &&
    existing.canvasAttempt != null &&
    attempt > existing.canvasAttempt
  ) {
    return true;
  }
  if (
    submittedAt &&
    existing.canvasSubmittedAt &&
    submittedAt.getTime() > existing.canvasSubmittedAt.getTime()
  ) {
    return true;
  }
  if (attempt != null && existing.canvasAttempt == null) return true;
  if (submittedAt && !existing.canvasSubmittedAt) return true;
  return false;
}

function parseWhen(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function postingPolicy(assignment: PullRequest["assignment"]): string {
  if (assignment.postingPolicy) return assignment.postingPolicy.slice(0, 32);
  if (assignment.post_manually === false) return "automatic";
  return "hold";
}
