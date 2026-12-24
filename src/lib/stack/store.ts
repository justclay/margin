import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, gte, inArray, lt, sum } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  aiRuns,
  assignments,
  classes,
  comments,
  grades,
  rubrics,
  submissions,
} from "@/lib/db/schema";
import type { GradeDraft } from "@/lib/grading/schema";
import { pointBounds } from "@/lib/marks/sum";
import { resolveRubric } from "@/lib/rubric/priority";
import { getRubric, type RubricRecord } from "@/lib/rubric/store";
import { ensureStarterRubric } from "@/lib/db/bootstrap";
import { removeUpload } from "@/lib/storage";
import { deriveStackStatus, type StackStatus } from "@/lib/stack/status";
import { SAMPLE_ESSAYS, SAMPLE_PROMPT, SAMPLE_STACK_TITLE } from "@/lib/stack/sample";
import type { VoiceLength, VoiceTone } from "@/lib/stack/voice";

export type StackSummary = {
  id: string;
  title: string;
  rubricName: string | null;
  essayCount: number;
  signedOffCount: number;
  flaggedCount: number;
  canvasDomain: string | null;
  status: StackStatus;
  cost: number;
  updatedAt: Date;
  pausedSubmissionId: string | null;
  pausedAt: Date | null;
};

export type StackEssay = {
  id: string;
  studentName: string;
  status: string;
  secondLook: boolean;
  intake: string;
  intakeNote: string | null;
  gradingError: string | null;
  pageLabel: string | null;
  fairCopyState: string;
  hasFile: boolean;
  pullFlag: string | null;
  pullFlagDetail: string | null;
  cost: number;
};

export type StackDetail = {
  id: string;
  title: string;
  prompt: string | null;
  voiceTone: string;
  voiceLength: string;
  nameVeil: boolean;
  rubricId: string | null;
  rubricName: string | null;
  canvasDomain: string | null;
  canvasAssignmentId: string | null;
  lastPulledAt: Date | null;
  className: string | null;
  status: StackStatus;
  cost: number;
  readyCount: number;
  flaggedCount: number;
  signedOffCount: number;
  pausedSubmissionId: string | null;
  pausedAt: Date | null;
  essays: StackEssay[];
};

export async function spentLast30Days(): Promise<number> {
  return spentSince(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
}

export async function spentSince(since: Date): Promise<number> {
  const [row] = await getDb()
    .select({ total: sum(aiRuns.cost) })
    .from(aiRuns)
    .where(gte(aiRuns.createdAt, since));
  return Number(row?.total ?? 0);
}

export async function listStacks(): Promise<StackSummary[]> {
  const db = getDb();
  const rows = await db.select().from(assignments).orderBy(desc(assignments.updatedAt));
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const essayRows = await db
    .select({
      assignmentId: submissions.assignmentId,
      status: submissions.status,
      signedOffAt: submissions.signedOffAt,
      pullFlag: submissions.pullFlag,
    })
    .from(submissions)
    .where(inArray(submissions.assignmentId, ids));
  const costRows = await db
    .select({
      assignmentId: aiRuns.assignmentId,
      total: sum(aiRuns.cost),
    })
    .from(aiRuns)
    .where(inArray(aiRuns.assignmentId, ids))
    .groupBy(aiRuns.assignmentId);

  const rubricIds = [
    ...new Set(
      rows
        .map((row) => resolveRubric(row).rubricId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const rubricRows =
    rubricIds.length === 0
      ? []
      : await db
          .select({ id: rubrics.id, name: rubrics.name })
          .from(rubrics)
          .where(inArray(rubrics.id, rubricIds));
  const rubricName = new Map(rubricRows.map((row) => [row.id, row.name]));
  const costByStack = new Map(
    costRows.map((row) => [row.assignmentId ?? "", Number(row.total ?? 0)]),
  );

  return rows.map((row) => {
    const essays = essayRows.filter((essay) => essay.assignmentId === row.id);
    const rubricId = resolveRubric(row).rubricId;
    return {
      id: row.id,
      title: row.title,
      rubricName: rubricId ? (rubricName.get(rubricId) ?? null) : null,
      essayCount: essays.length,
      signedOffCount: essays.filter(
        (essay) => essay.signedOffAt || essay.status === "signed_off",
      ).length,
      flaggedCount: essays.filter((essay) => Boolean(essay.pullFlag)).length,
      canvasDomain: row.canvasDomain,
      status: deriveStackStatus(essays.map((essay) => essay.status)),
      cost: costByStack.get(row.id) ?? 0,
      updatedAt: row.updatedAt,
      pausedSubmissionId: row.pausedSubmissionId,
      pausedAt: row.pausedAt,
    };
  });
}

export async function getStack(id: string): Promise<StackDetail | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(assignments)
    .where(eq(assignments.id, id))
    .limit(1);
  if (!row) return null;
  const essays = await db
    .select()
    .from(submissions)
    .where(eq(submissions.assignmentId, id))
    .orderBy(asc(submissions.createdAt));
  const costs = await submissionCosts(essays.map((essay) => essay.id));
  const [costRow] = await db
    .select({ total: sum(aiRuns.cost) })
    .from(aiRuns)
    .where(eq(aiRuns.assignmentId, id));
  const choice = resolveRubric(row);
  const rubric = choice.rubricId ? await getRubric(choice.rubricId) : null;
  const klass = row.classId
    ? (
        await db
          .select({ name: classes.name })
          .from(classes)
          .where(eq(classes.id, row.classId))
          .limit(1)
      )[0]
    : null;
  return {
    id: row.id,
    title: row.title,
    prompt: row.prompt,
    voiceTone: row.voiceTone,
    voiceLength: row.voiceLength,
    nameVeil: row.nameVeil,
    rubricId: rubric?.status === "ready" ? rubric.id : null,
    rubricName: rubric?.status === "ready" ? rubric.name : null,
    canvasDomain: row.canvasDomain,
    canvasAssignmentId: row.canvasAssignmentId,
    lastPulledAt: row.lastPulledAt,
    className: klass?.name ?? null,
    status: deriveStackStatus(essays.map((essay) => essay.status)),
    cost: Number(costRow?.total ?? 0),
    readyCount: essays.filter((essay) => essay.status === "ready").length,
    flaggedCount: essays.filter((essay) => Boolean(essay.pullFlag)).length,
    signedOffCount: essays.filter(
      (essay) => essay.signedOffAt || essay.status === "signed_off",
    ).length,
    pausedSubmissionId: row.pausedSubmissionId,
    pausedAt: row.pausedAt,
    essays: essays.map((essay) => ({
      id: essay.id,
      studentName: essay.studentName,
      status: essay.status,
      secondLook: essay.secondLook,
      intake: essay.intake,
      intakeNote: essay.intakeNote,
      gradingError: essay.gradingError,
      pageLabel: essay.pageLabel,
      fairCopyState: essay.fairCopyState,
      hasFile: Boolean(essay.fileKey),
      pullFlag: essay.pullFlag,
      pullFlagDetail: essay.pullFlagDetail,
      cost: costs.get(essay.id) ?? 0,
    })),
  };
}

export async function createStack(input: {
  title: string;
  prompt: string;
  userId: string;
  voiceTone: VoiceTone;
  voiceLength: VoiceLength;
  nameVeil: boolean;
  shelfRubricId?: string | null;
  uploadedRubricId?: string | null;
}): Promise<string> {
  const id = randomUUID();
  await getDb()
    .insert(assignments)
    .values({
      id,
      title: input.title,
      prompt: input.prompt.trim() || null,
      shelfRubricId: input.shelfRubricId ?? null,
      uploadedRubricId: input.uploadedRubricId ?? null,
      voiceTone: input.voiceTone,
      voiceLength: input.voiceLength,
      nameVeil: input.nameVeil,
      createdBy: input.userId,
      postingPolicy: "hold",
    });
  return id;
}

export async function attachShelfRubric(
  stackId: string,
  rubricId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const rubric = await getRubric(rubricId);
  if (!rubric || rubric.status !== "ready") {
    return { ok: false, error: "Choose a rubric that is already on the shelf." };
  }
  const [stack] = await getDb()
    .select({ id: assignments.id })
    .from(assignments)
    .where(eq(assignments.id, stackId))
    .limit(1);
  if (!stack) return { ok: false, error: "That stack is no longer on the desk." };
  await getDb()
    .update(assignments)
    .set({ shelfRubricId: rubric.id, updatedAt: new Date() })
    .where(eq(assignments.id, stackId));
  return { ok: true };
}

export async function loadSampleStack(
  userId: string,
): Promise<{ id: string; created: boolean }> {
  const db = getDb();
  const [existing] = await db
    .select({ id: assignments.id })
    .from(assignments)
    .where(eq(assignments.title, SAMPLE_STACK_TITLE))
    .limit(1);
  if (existing) return { id: existing.id, created: false };

  const rubricId = await ensureStarterRubric();
  const id = await createStack({
    title: SAMPLE_STACK_TITLE,
    prompt: SAMPLE_PROMPT,
    userId,
    voiceTone: "kind",
    voiceLength: "medium",
    nameVeil: true,
    shelfRubricId: rubricId,
  });
  for (const essay of SAMPLE_ESSAYS) {
    await insertSubmission({
      assignmentId: id,
      studentName: essay.studentName,
      essayText: essay.text,
      intake: "paste",
      sourceType: "paste",
      status: "ready",
      fairCopyState: "not_needed",
    });
  }
  return { id, created: true };
}

export async function submissionCosts(ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const rows = await getDb()
    .select({
      submissionId: aiRuns.submissionId,
      total: sum(aiRuns.cost),
    })
    .from(aiRuns)
    .where(inArray(aiRuns.submissionId, ids))
    .groupBy(aiRuns.submissionId);
  return new Map(rows.map((row) => [row.submissionId ?? "", Number(row.total ?? 0)]));
}

export async function stackRubric(
  stackId: string,
): Promise<{ stack: typeof assignments.$inferSelect; rubric: RubricRecord } | null> {
  const [stack] = await getDb()
    .select()
    .from(assignments)
    .where(eq(assignments.id, stackId))
    .limit(1);
  if (!stack) return null;
  const choice = resolveRubric(stack);
  if (!choice.rubricId) return null;
  const rubric = await getRubric(choice.rubricId);
  if (!rubric || rubric.status !== "ready" || rubric.criteria.some((line) => !line.id)) {
    return null;
  }
  return { stack, rubric };
}

export async function getSubmission(id: string) {
  const [row] = await getDb()
    .select()
    .from(submissions)
    .where(eq(submissions.id, id))
    .limit(1);
  return row ?? null;
}

export async function insertSubmission(input: {
  assignmentId: string;
  studentName: string;
  essayText: string | null;
  intake: string;
  sourceType: string;
  status: string;
  fairCopyState: string;
  fileKey?: string | null;
  fileName?: string | null;
  fileMime?: string | null;
  pageLabel?: string | null;
  intakeNote?: string | null;
}) {
  const id = randomUUID();
  await getDb()
    .insert(submissions)
    .values({
      id,
      assignmentId: input.assignmentId,
      studentName: input.studentName,
      essayText: input.essayText,
      intake: input.intake,
      sourceType: input.sourceType,
      status: input.status,
      fairCopyState: input.fairCopyState,
      fileKey: input.fileKey ?? null,
      fileName: input.fileName ?? null,
      fileMime: input.fileMime ?? null,
      pageLabel: input.pageLabel ?? null,
      intakeNote: input.intakeNote ?? null,
    });
  await touchStack(input.assignmentId);
  return id;
}

export async function deleteStack(id: string) {
  await getDb().delete(assignments).where(eq(assignments.id, id));
}

export async function touchStack(id: string) {
  await getDb()
    .update(assignments)
    .set({ updatedAt: new Date() })
    .where(eq(assignments.id, id));
}

export async function removeSubmission(id: string): Promise<void> {
  const row = await getSubmission(id);
  if (!row) return;
  await getDb().delete(submissions).where(eq(submissions.id, id));
  if (row.fileKey) await removeUpload(row.fileKey);
  await touchStack(row.assignmentId);
}

export type ReviewModel = {
  stackId: string;
  stackTitle: string;
  nameVeil: boolean;
  voiceTone: string;
  voiceLength: string;
  essay: typeof submissions.$inferSelect;
  cost: number;
  rubric: RubricRecord | null;
  marks: (typeof grades.$inferSelect)[];
  notes: (typeof comments.$inferSelect)[];
};

export async function getReview(
  stackId: string,
  essayId: string,
): Promise<ReviewModel | null> {
  const essay = await getSubmission(essayId);
  if (!essay || essay.assignmentId !== stackId) return null;
  const [stack] = await getDb()
    .select()
    .from(assignments)
    .where(eq(assignments.id, stackId))
    .limit(1);
  if (!stack) return null;
  const choice = resolveRubric(stack);
  const rubric = choice.rubricId ? await getRubric(choice.rubricId) : null;
  const marks = await getDb()
    .select()
    .from(grades)
    .where(eq(grades.submissionId, essayId));
  const notes = await getDb()
    .select()
    .from(comments)
    .where(eq(comments.submissionId, essayId))
    .orderBy(asc(comments.createdAt));
  const costs = await submissionCosts([essayId]);
  return {
    stackId,
    stackTitle: stack.title,
    nameVeil: stack.nameVeil,
    voiceTone: stack.voiceTone,
    voiceLength: stack.voiceLength,
    essay,
    cost: costs.get(essayId) ?? 0,
    rubric: rubric?.status === "ready" ? rubric : null,
    marks,
    notes,
  };
}

export async function persistFirstPass(
  submissionId: string,
  grade: GradeDraft,
): Promise<void> {
  const essay = await getSubmission(submissionId);
  if (!essay) return;
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx
      .delete(comments)
      .where(and(eq(comments.submissionId, submissionId), eq(comments.author, "margin")));
    const existing = await tx
      .select()
      .from(grades)
      .where(eq(grades.submissionId, submissionId));
    for (const mark of grade.marks) {
      const prior = existing.find((row) => row.criterionId === mark.criterionId);
      const teacherEdited =
        prior?.finalMark != null &&
        prior.aiMark != null &&
        Math.abs(prior.finalMark - prior.aiMark) > 0.001;
      if (prior) {
        await tx
          .update(grades)
          .set({
            aiMark: mark.points,
            finalMark: teacherEdited ? prior.finalMark : mark.points,
            evidenceQuotes: mark.evidence,
            confidence: grade.confidence,
            signedOff: false,
            updatedAt: new Date(),
          })
          .where(eq(grades.id, prior.id));
      } else {
        await tx.insert(grades).values({
          submissionId,
          criterionId: mark.criterionId,
          aiMark: mark.points,
          finalMark: mark.points,
          evidenceQuotes: mark.evidence,
          confidence: grade.confidence,
          signedOff: false,
        });
      }
      for (const note of mark.notes) {
        if (!note.text.trim()) continue;
        await tx.insert(comments).values({
          submissionId,
          criterionId: mark.criterionId,
          text: note.text.trim(),
          anchoredPassage: note.passage.trim() || null,
          author: "margin",
        });
      }
    }
    await tx
      .update(submissions)
      .set({
        status: "graded",
        overallNote: grade.overall || null,
        confidence: grade.confidence,
        secondLook: grade.secondLook,
        secondLookReason: grade.secondLookReason || null,
        gradingError: null,
        signedOffAt: null,
        updatedAt: new Date(),
      })
      .where(eq(submissions.id, submissionId));
  });
  await touchStack(essay.assignmentId);
}

export async function markGradingFailed(
  submissionId: string,
  error: string,
): Promise<void> {
  const essay = await getSubmission(submissionId);
  if (!essay) return;
  await getDb()
    .update(submissions)
    .set({
      status: "second_look",
      secondLook: true,
      secondLookReason: error,
      gradingError: error,
      updatedAt: new Date(),
    })
    .where(eq(submissions.id, submissionId));
  await touchStack(essay.assignmentId);
}

export async function claimReady(stackId: string, limit: number): Promise<string[]> {
  const db = getDb();
  const staleBefore = new Date(Date.now() - 3 * 60 * 1000);
  await db
    .update(submissions)
    .set({ status: "ready", updatedAt: new Date() })
    .where(
      and(
        eq(submissions.assignmentId, stackId),
        eq(submissions.status, "grading"),
        lt(submissions.updatedAt, staleBefore),
      ),
    );
  const ready = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(and(eq(submissions.assignmentId, stackId), eq(submissions.status, "ready")))
    .orderBy(asc(submissions.createdAt))
    .limit(limit);
  const claimed: string[] = [];
  for (const row of ready) {
    const result = await db
      .update(submissions)
      .set({ status: "grading", updatedAt: new Date() })
      .where(and(eq(submissions.id, row.id), eq(submissions.status, "ready")));
    if (affectedRows(result) > 0) claimed.push(row.id);
  }
  return claimed;
}

export async function countReady(stackId: string): Promise<number> {
  const [row] = await getDb()
    .select({ total: count() })
    .from(submissions)
    .where(and(eq(submissions.assignmentId, stackId), eq(submissions.status, "ready")));
  return Number(row?.total ?? 0);
}

export function affectedRows(result: unknown): number {
  if (!result || typeof result !== "object") return 0;
  if ("affectedRows" in result && typeof result.affectedRows === "number") {
    return result.affectedRows;
  }
  if (Array.isArray(result)) {
    const header = result[0] as { affectedRows?: number } | undefined;
    return header?.affectedRows ?? 0;
  }
  return 0;
}

export async function saveFinalMarks(input: {
  submissionId: string;
  marks: { criterionId: string; finalMark: number }[];
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const review = await loadOwned(input.submissionId);
  if (!review.ok) return review;
  if (!review.rubric)
    return { ok: false, error: "This stack needs a rubric before it has marks." };
  const allowed = new Map(
    review.rubric.criteria
      .filter((line) => line.id)
      .map((line) => [line.id as string, pointBounds(line)]),
  );
  for (const mark of input.marks) {
    const bounds = allowed.get(mark.criterionId);
    if (!bounds) return { ok: false, error: "One of those lines is not on this rubric." };
    if (mark.finalMark < bounds.min - 0.001 || mark.finalMark > bounds.max + 0.001) {
      return {
        ok: false,
        error: `Marks need to stay between ${bounds.min} and ${bounds.max}.`,
      };
    }
  }
  const db = getDb();
  const existing = await db
    .select()
    .from(grades)
    .where(eq(grades.submissionId, input.submissionId));
  await db.transaction(async (tx) => {
    for (const mark of input.marks) {
      const prior = existing.find((row) => row.criterionId === mark.criterionId);
      if (prior) {
        await tx
          .update(grades)
          .set({ finalMark: mark.finalMark, signedOff: false, updatedAt: new Date() })
          .where(eq(grades.id, prior.id));
      } else {
        await tx.insert(grades).values({
          submissionId: input.submissionId,
          criterionId: mark.criterionId,
          finalMark: mark.finalMark,
          evidenceQuotes: [],
          signedOff: false,
        });
      }
    }
    await tx
      .update(submissions)
      .set({
        status: review.essay.status === "signed_off" ? "graded" : review.essay.status,
        signedOffAt: null,
        updatedAt: new Date(),
      })
      .where(eq(submissions.id, input.submissionId));
  });
  await touchStack(review.essay.assignmentId);
  return { ok: true };
}

export async function signOffEssay(
  submissionId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const review = await loadOwned(submissionId);
  if (!review.ok) return review;
  if (!review.rubric)
    return { ok: false, error: "This stack needs a rubric before sign off." };
  if (!review.essay.essayText?.trim()) {
    return { ok: false, error: "There is no essay text to sign off." };
  }
  const existing = await getDb()
    .select()
    .from(grades)
    .where(eq(grades.submissionId, submissionId));
  for (const line of review.rubric.criteria) {
    const mark = existing.find((row) => row.criterionId === line.id);
    if (mark?.finalMark == null) {
      return { ok: false, error: "Add a mark for each line before you sign off." };
    }
  }
  const now = new Date();
  await getDb().transaction(async (tx) => {
    await tx
      .update(grades)
      .set({ signedOff: true, updatedAt: now })
      .where(eq(grades.submissionId, submissionId));
    await tx
      .update(submissions)
      .set({ status: "signed_off", signedOffAt: now, updatedAt: now })
      .where(eq(submissions.id, submissionId));
  });
  await touchStack(review.essay.assignmentId);
  return { ok: true };
}

export async function clearSignOff(submissionId: string): Promise<void> {
  const essay = await getSubmission(submissionId);
  if (!essay) return;
  const now = new Date();
  await getDb().transaction(async (tx) => {
    await tx
      .update(grades)
      .set({ signedOff: false, updatedAt: now })
      .where(eq(grades.submissionId, submissionId));
    await tx
      .update(submissions)
      .set({
        status: essay.essayText?.trim() ? "graded" : essay.status,
        signedOffAt: null,
        updatedAt: now,
      })
      .where(eq(submissions.id, submissionId));
  });
  await touchStack(essay.assignmentId);
}

export async function saveOverall(submissionId: string, text: string): Promise<void> {
  const essay = await getSubmission(submissionId);
  if (!essay) return;
  await getDb()
    .update(submissions)
    .set({ overallNote: text.trim() || null, updatedAt: new Date() })
    .where(eq(submissions.id, submissionId));
  await touchStack(essay.assignmentId);
}

export async function addNote(input: {
  submissionId: string;
  text: string;
  passage: string;
  criterionId: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const essay = await getSubmission(input.submissionId);
  if (!essay) return { ok: false, error: "That hand-in is no longer in the stack." };
  const text = input.text.trim();
  if (!text) return { ok: false, error: "Write the note before saving it." };
  await getDb()
    .insert(comments)
    .values({
      submissionId: input.submissionId,
      criterionId: input.criterionId,
      text,
      anchoredPassage: input.passage.trim() || null,
      author: "teacher",
    });
  await touchStack(essay.assignmentId);
  return { ok: true };
}

export async function updateNote(
  noteId: string,
  text: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const body = text.trim();
  if (!body) return { ok: false, error: "A margin note needs words." };
  const [note] = await getDb()
    .select()
    .from(comments)
    .where(eq(comments.id, noteId))
    .limit(1);
  if (!note) return { ok: false, error: "That note is no longer there." };
  await getDb()
    .update(comments)
    .set({ text: body, updatedAt: new Date() })
    .where(eq(comments.id, noteId));
  const essay = await getSubmission(note.submissionId);
  if (essay) await touchStack(essay.assignmentId);
  return { ok: true };
}

export async function removeNote(noteId: string): Promise<void> {
  const [note] = await getDb()
    .select()
    .from(comments)
    .where(eq(comments.id, noteId))
    .limit(1);
  if (!note) return;
  await getDb().delete(comments).where(eq(comments.id, noteId));
  const essay = await getSubmission(note.submissionId);
  if (essay) await touchStack(essay.assignmentId);
}

export async function saveFairCopy(
  submissionId: string,
  text: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const essay = await getSubmission(submissionId);
  if (!essay) return { ok: false, error: "That hand-in is no longer in the stack." };
  await getDb()
    .update(submissions)
    .set({
      fairCopy: text,
      fairCopyState: "drafted",
      status: essay.status === "signed_off" ? essay.status : "fair_copy",
      updatedAt: new Date(),
    })
    .where(eq(submissions.id, submissionId));
  await touchStack(essay.assignmentId);
  return { ok: true };
}

export async function approveFairCopy(
  submissionId: string,
  text: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const essay = await getSubmission(submissionId);
  if (!essay) return { ok: false, error: "That hand-in is no longer in the stack." };
  const transcript = text.trim();
  if (!transcript) {
    return {
      ok: false,
      error:
        "The fair copy is empty. Type the words you can read, or mark a gap as [illegible].",
    };
  }
  await getDb()
    .update(submissions)
    .set({
      fairCopy: transcript,
      essayText: transcript,
      fairCopyState: "approved",
      status: "ready",
      intakeNote: null,
      gradingError: null,
      updatedAt: new Date(),
    })
    .where(eq(submissions.id, submissionId));
  await touchStack(essay.assignmentId);
  return { ok: true };
}

export async function saveTranscript(
  submissionId: string,
  transcript: string,
  confidence: number,
  note: string | null = null,
): Promise<void> {
  const essay = await getSubmission(submissionId);
  if (!essay) return;
  await getDb()
    .update(submissions)
    .set({
      fairCopy: transcript,
      fairCopyState: "drafted",
      status: "fair_copy",
      confidence,
      intakeNote: note,
      updatedAt: new Date(),
    })
    .where(eq(submissions.id, submissionId));
  await touchStack(essay.assignmentId);
}

async function loadOwned(
  submissionId: string,
): Promise<
  | { ok: true; essay: typeof submissions.$inferSelect; rubric: RubricRecord | null }
  | { ok: false; error: string }
> {
  const essay = await getSubmission(submissionId);
  if (!essay) return { ok: false, error: "That hand-in is no longer in the stack." };
  const loaded = await stackRubric(essay.assignmentId);
  return { ok: true, essay, rubric: loaded?.rubric ?? null };
}

export async function listStackEssays(stackId: string) {
  return getDb()
    .select({
      id: submissions.id,
      studentName: submissions.studentName,
      status: submissions.status,
      secondLook: submissions.secondLook,
      signedOffAt: submissions.signedOffAt,
    })
    .from(submissions)
    .where(eq(submissions.assignmentId, stackId))
    .orderBy(asc(submissions.createdAt));
}

export async function pauseStack(
  stackId: string,
  submissionId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const essay = await getSubmission(submissionId);
  if (!essay || essay.assignmentId !== stackId) {
    return { ok: false, error: "That essay is no longer in the stack." };
  }
  await getDb()
    .update(assignments)
    .set({
      pausedSubmissionId: submissionId,
      pausedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(assignments.id, stackId));
  return { ok: true };
}

export async function clearPause(stackId: string): Promise<void> {
  await getDb()
    .update(assignments)
    .set({ pausedSubmissionId: null, pausedAt: null, updatedAt: new Date() })
    .where(eq(assignments.id, stackId));
}

export async function listPausedStacks(): Promise<
  {
    id: string;
    title: string;
    pausedSubmissionId: string;
    pausedAt: Date | null;
  }[]
> {
  const rows = await getDb()
    .select({
      id: assignments.id,
      title: assignments.title,
      pausedSubmissionId: assignments.pausedSubmissionId,
      pausedAt: assignments.pausedAt,
    })
    .from(assignments)
    .orderBy(desc(assignments.pausedAt));
  return rows.flatMap((row) =>
    row.pausedSubmissionId
      ? [
          {
            id: row.id,
            title: row.title,
            pausedSubmissionId: row.pausedSubmissionId,
            pausedAt: row.pausedAt,
          },
        ]
      : [],
  );
}
