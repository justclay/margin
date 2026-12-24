import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { assignments, comments, criteria, grades, submissions } from "@/lib/db/schema";
import { sumFinalMarks } from "@/lib/marks/sum";
import { resolveRubric } from "@/lib/rubric/priority";
import { criterionCommentText, overallCommentText } from "@/lib/return/comment";
import { feedbackPdfFilename } from "@/lib/return/filename";
import { containsMarginBreadcrumb } from "@/lib/return/branding";

export type RubricAssessmentRow = {
  points: number;
  comments: string;
};

export type ReturnableSubmission = {
  submissionId: string;
  canvasUserId: string;
  studentName: string;
  postedGrade: number;
  commentText: string;
  rubricAssessment: Record<string, RubricAssessmentRow>;
  includePdf: boolean;
  pdfFilename: string;
  pdfPath: string;
  returnStatus: string;
  returnError: string | null;
};

export type ReturnSheetRow = {
  submissionId: string;
  studentName: string;
  canvasUserId: string | null;
  postedGrade: number | null;
  commentPreview: string;
  rubricRows: { name: string; points: number | null; comments: string }[];
  includePdf: boolean;
  returnStatus: string;
  returnError: string | null;
  signedOff: boolean;
  returnable: boolean;
  skipReason: string | null;
};

export type ReturnSheet = {
  stackId: string;
  title: string;
  canvasDomain: string | null;
  canvasCourseId: string | null;
  canvasAssignmentId: string | null;
  postingPolicy: string;
  canvasPostManually: boolean | null;
  unsignedLeftOut: number;
  signedOffCount: number;
  readyCount: number;
  failedCount: number;
  returnedCount: number;
  rows: ReturnSheetRow[];
};

export type ReturnPayload = {
  stackId: string;
  canvasDomain: string | null;
  canvasCourseId: string | null;
  canvasAssignmentId: string | null;
  postingPolicy: string;
  canvasPostManually: boolean | null;
  unsignedLeftOut: number;
  readyCount: number;
  failedCount: number;
  returnedCount: number;
  submissions: ReturnableSubmission[];
};

export function postingPolicyNote(input: {
  postingPolicy: string;
  canvasPostManually: boolean | null;
}): string {
  if (input.canvasPostManually === true || input.postingPolicy === "hold") {
    return "Canvas is set to hold grades until you post them. Returned marks stay hidden from students until you post.";
  }
  if (input.canvasPostManually === false || input.postingPolicy === "automatic") {
    return "Canvas may show these grades to students as soon as they arrive. Check the assignment’s posting policy if that is not what you want.";
  }
  return "Check Canvas’s grade posting policy before you return these marks. Margin could not tell whether grades post automatically.";
}

export function returnStatusLabel(status: string): string {
  if (status === "returned") return "Returned";
  if (status === "returning") return "Returning";
  if (status === "error") return "Error";
  return "Ready";
}

export async function loadReturnSheet(stackId: string): Promise<ReturnSheet | null> {
  const loaded = await loadReturnContext(stackId);
  if (!loaded) return null;
  const unsignedLeftOut = loaded.essays.filter((essay) => !essay.signedOff).length;
  const rows = loaded.essays.map((essay) => sheetRow(essay, loaded));
  return {
    stackId,
    title: loaded.stack.title,
    canvasDomain: loaded.stack.canvasDomain,
    canvasCourseId: loaded.stack.canvasCourseId,
    canvasAssignmentId: loaded.stack.canvasAssignmentId,
    postingPolicy: loaded.stack.postingPolicy,
    canvasPostManually: loaded.stack.canvasPostManually,
    unsignedLeftOut,
    signedOffCount: loaded.essays.filter((essay) => essay.signedOff).length,
    readyCount: rows.filter((row) => row.returnable && row.returnStatus !== "returned")
      .length,
    failedCount: rows.filter((row) => row.returnStatus === "error").length,
    returnedCount: rows.filter((row) => row.returnStatus === "returned").length,
    rows,
  };
}

export async function loadReturnPayload(input: {
  stackId: string;
  retryFailedOnly?: boolean;
  includeReturned?: boolean;
  submissionIds?: string[];
}): Promise<ReturnPayload | null> {
  const loaded = await loadReturnContext(input.stackId);
  if (!loaded) return null;
  const unsignedLeftOut = loaded.essays.filter((essay) => !essay.signedOff).length;
  const wanted = new Set(input.submissionIds ?? []);
  const submissionsOut: ReturnableSubmission[] = [];
  for (const essay of loaded.essays) {
    if (!essay.signedOff || !essay.canvasUserId) continue;
    if (wanted.size > 0 && !wanted.has(essay.id)) continue;
    if (input.retryFailedOnly && essay.returnStatus !== "error") continue;
    if (
      !input.includeReturned &&
      !input.retryFailedOnly &&
      essay.returnStatus === "returned"
    ) {
      continue;
    }
    const built = buildReturnable(essay, loaded);
    if (!built) continue;
    submissionsOut.push(built);
  }
  const payload: ReturnPayload = {
    stackId: input.stackId,
    canvasDomain: loaded.stack.canvasDomain,
    canvasCourseId: loaded.stack.canvasCourseId,
    canvasAssignmentId: loaded.stack.canvasAssignmentId,
    postingPolicy: loaded.stack.postingPolicy,
    canvasPostManually: loaded.stack.canvasPostManually,
    unsignedLeftOut,
    readyCount: submissionsOut.filter((row) => row.returnStatus !== "returned").length,
    failedCount: loaded.essays.filter((essay) => essay.returnStatus === "error").length,
    returnedCount: loaded.essays.filter((essay) => essay.returnStatus === "returned")
      .length,
    submissions: submissionsOut,
  };
  assertUnbrandedPayload(payload);
  return payload;
}

export async function findStackForCanvasAssignment(input: {
  canvasDomain: string;
  canvasCourseId: string;
  canvasAssignmentId: string;
}): Promise<string | null> {
  const [row] = await getDb()
    .select({ id: assignments.id })
    .from(assignments)
    .where(
      and(
        eq(assignments.canvasDomain, input.canvasDomain),
        eq(assignments.canvasAssignmentId, input.canvasAssignmentId),
      ),
    )
    .limit(1);
  if (!row) return null;
  if (input.canvasCourseId) {
    const [full] = await getDb()
      .select({ canvasCourseId: assignments.canvasCourseId })
      .from(assignments)
      .where(eq(assignments.id, row.id))
      .limit(1);
    if (full?.canvasCourseId && full.canvasCourseId !== input.canvasCourseId) {
      return row.id;
    }
  }
  return row.id;
}

type LoadedEssay = {
  id: string;
  studentName: string;
  canvasUserId: string | null;
  signedOff: boolean;
  overallNote: string | null;
  returnStatus: string;
  returnError: string | null;
  returnIncludePdf: boolean;
  marks: { criterionId: string; finalMark: number | null }[];
  notes: { criterionId: string | null; text: string }[];
};

type LoadedContext = {
  stack: typeof assignments.$inferSelect;
  essays: LoadedEssay[];
  lines: {
    id: string;
    name: string;
    canvasCriterionId: string | null;
  }[];
};

async function loadReturnContext(stackId: string): Promise<LoadedContext | null> {
  const db = getDb();
  const [stack] = await db
    .select()
    .from(assignments)
    .where(eq(assignments.id, stackId))
    .limit(1);
  if (!stack) return null;
  const essayRows = await db
    .select()
    .from(submissions)
    .where(eq(submissions.assignmentId, stackId))
    .orderBy(asc(submissions.createdAt));
  const ids = essayRows.map((essay) => essay.id);
  const markRows =
    ids.length === 0
      ? []
      : await db.select().from(grades).where(inArray(grades.submissionId, ids));
  const noteRows =
    ids.length === 0
      ? []
      : await db
          .select()
          .from(comments)
          .where(inArray(comments.submissionId, ids))
          .orderBy(asc(comments.createdAt));
  const rubricId = resolveRubric(stack).rubricId;
  const lineRows = rubricId
    ? await db
        .select()
        .from(criteria)
        .where(eq(criteria.rubricId, rubricId))
        .orderBy(asc(criteria.sortOrder))
    : [];
  return {
    stack,
    lines: lineRows.map((line) => ({
      id: line.id,
      name: line.name,
      canvasCriterionId: line.canvasCriterionId,
    })),
    essays: essayRows.map((essay) => ({
      id: essay.id,
      studentName: essay.studentName,
      canvasUserId: essay.canvasUserId,
      signedOff: Boolean(essay.signedOffAt) || essay.status === "signed_off",
      overallNote: essay.overallNote,
      returnStatus: essay.returnStatus,
      returnError: essay.returnError,
      returnIncludePdf: essay.returnIncludePdf,
      marks: markRows
        .filter((mark) => mark.submissionId === essay.id)
        .map((mark) => ({
          criterionId: mark.criterionId,
          finalMark: mark.finalMark,
        })),
      notes: noteRows
        .filter((note) => note.submissionId === essay.id)
        .map((note) => ({ criterionId: note.criterionId, text: note.text })),
    })),
  };
}

function sheetRow(essay: LoadedEssay, loaded: LoadedContext): ReturnSheetRow {
  const postedGrade = sumFinalMarks(essay.marks);
  const commentPreview = overallCommentText({
    overallNote: essay.overallNote,
    notes: essay.notes,
  });
  const rubricRows = loaded.lines.map((line) => {
    const mark = essay.marks.find((row) => row.criterionId === line.id);
    return {
      name: line.name,
      points: mark?.finalMark ?? null,
      comments: criterionCommentText(line.id, essay.notes),
    };
  });
  let skipReason: string | null = null;
  if (!essay.signedOff) skipReason = "Not signed off";
  else if (!loaded.stack.canvasAssignmentId) {
    skipReason = "This stack is not linked to a Canvas assignment";
  } else if (!essay.canvasUserId) {
    skipReason = "No Canvas student id on this essay";
  } else if (postedGrade == null) skipReason = "No point grade to send";
  return {
    submissionId: essay.id,
    studentName: essay.studentName,
    canvasUserId: essay.canvasUserId,
    postedGrade,
    commentPreview,
    rubricRows,
    includePdf: essay.returnIncludePdf,
    returnStatus: essay.returnStatus,
    returnError: essay.returnError,
    signedOff: essay.signedOff,
    returnable: skipReason == null,
    skipReason,
  };
}

function buildReturnable(
  essay: LoadedEssay,
  loaded: LoadedContext,
): ReturnableSubmission | null {
  if (!essay.canvasUserId) return null;
  const postedGrade = sumFinalMarks(essay.marks);
  if (postedGrade == null) return null;
  const rubricAssessment: Record<string, RubricAssessmentRow> = {};
  for (const line of loaded.lines) {
    if (!line.canvasCriterionId) continue;
    const mark = essay.marks.find((row) => row.criterionId === line.id);
    if (mark?.finalMark == null) continue;
    rubricAssessment[line.canvasCriterionId] = {
      points: mark.finalMark,
      comments: criterionCommentText(line.id, essay.notes),
    };
  }
  return {
    submissionId: essay.id,
    canvasUserId: essay.canvasUserId,
    studentName: essay.studentName,
    postedGrade,
    commentText: overallCommentText({
      overallNote: essay.overallNote,
      notes: essay.notes,
    }),
    rubricAssessment,
    includePdf: essay.returnIncludePdf,
    pdfFilename: feedbackPdfFilename(essay.studentName),
    pdfPath: `/api/extension/stacks/${loaded.stack.id}/feedback-pdf?submissionId=${essay.id}`,
    returnStatus: essay.returnStatus,
    returnError: essay.returnError,
  };
}

export function assertUnbrandedPayload(payload: ReturnPayload): void {
  const blob = JSON.stringify(payload);
  if (containsMarginBreadcrumb(blob.replaceAll(payload.stackId, ""))) {
    const withoutPaths = blob.replace(/\/api\/extension\/[^"]+/g, "");
    if (containsMarginBreadcrumb(withoutPaths.replaceAll(payload.stackId, ""))) {
      throw new Error("Return payload still contains a Margin breadcrumb.");
    }
  }
  for (const row of payload.submissions) {
    if (containsMarginBreadcrumb(row.commentText)) {
      throw new Error("A Canvas comment still contains a Margin breadcrumb.");
    }
    if (row.pdfFilename.toLowerCase().includes("margin")) {
      throw new Error("A feedback PDF filename still contains Margin.");
    }
    for (const assessment of Object.values(row.rubricAssessment)) {
      if (containsMarginBreadcrumb(assessment.comments)) {
        throw new Error("A rubric comment still contains a Margin breadcrumb.");
      }
    }
  }
}
