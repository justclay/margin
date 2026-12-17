import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  assignments,
  comments,
  criteria,
  grades,
  rubrics,
  submissions,
} from "@/lib/db/schema";
import type { CriterionMark } from "@/lib/grading/schema";
import { resolveRubric } from "@/lib/rubric/priority";
import { getRubric, type RubricRecord } from "@/lib/rubric/store";

export type AssignmentSummary = {
  id: string;
  title: string;
  prompt: string | null;
  rubricId: string | null;
  rubricName: string | null;
  waiting: number;
  read: number;
  signed: number;
};

export async function listAssignments(): Promise<AssignmentSummary[]> {
  const db = getDb();
  const rows = await db.select().from(assignments).orderBy(desc(assignments.createdAt));
  if (rows.length === 0) return [];
  const essays = await db
    .select({
      assignmentId: submissions.assignmentId,
      status: submissions.status,
    })
    .from(submissions)
    .where(
      inArray(
        submissions.assignmentId,
        rows.map((row) => row.id),
      ),
    );
  const rubricIds = rows
    .map((row) => resolveRubric(row).rubricId)
    .filter((id): id is string => Boolean(id));
  const rubricRows =
    rubricIds.length === 0
      ? []
      : await db
          .select({ id: rubrics.id, name: rubrics.name })
          .from(rubrics)
          .where(inArray(rubrics.id, rubricIds));
  const names = new Map(rubricRows.map((row) => [row.id, row.name]));
  return rows.map((row) => {
    const choice = resolveRubric(row);
    const mine = essays.filter((essay) => essay.assignmentId === row.id);
    return {
      id: row.id,
      title: row.title,
      prompt: row.prompt,
      rubricId: choice.rubricId,
      rubricName: choice.rubricId ? (names.get(choice.rubricId) ?? null) : null,
      waiting: mine.filter((essay) => essay.status === "received").length,
      read: mine.filter((essay) => essay.status === "marked").length,
      signed: mine.filter((essay) => essay.status === "signed").length,
    };
  });
}

export async function waitingEssayCount(): Promise<number> {
  const db = getDb();
  const rows = await db
    .select({ status: submissions.status })
    .from(submissions)
    .where(eq(submissions.status, "received"));
  return rows.length;
}

function attachRubric(source: string, fileKey: string | null, rubricId: string) {
  if (source === "canvas") return { canvasRubricId: rubricId };
  if (fileKey) return { uploadedRubricId: rubricId };
  return { shelfRubricId: rubricId };
}

export async function createAssignment(input: {
  title: string;
  prompt: string;
  rubricId: string;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const title = input.title.trim();
  if (!title) return { ok: false, error: "Give the assignment a title." };
  if (title.length > 200) return { ok: false, error: "That title is too long." };
  const rubric = await getRubric(input.rubricId);
  if (!rubric || rubric.status !== "ready") {
    return { ok: false, error: "Choose a rubric from the shelf." };
  }
  const id = randomUUID();
  await getDb()
    .insert(assignments)
    .values({
      id,
      title,
      prompt: input.prompt.trim() || null,
      postingPolicy: "hold",
      ...attachRubric(rubric.source, rubric.fileKey, rubric.id),
    });
  return { ok: true, id };
}

export async function getAssignment(id: string) {
  const db = getDb();
  const [row] = await db
    .select()
    .from(assignments)
    .where(eq(assignments.id, id))
    .limit(1);
  if (!row) return null;
  const choice = resolveRubric(row);
  const rubric = choice.rubricId ? await getRubric(choice.rubricId) : null;
  const essays = await db
    .select()
    .from(submissions)
    .where(eq(submissions.assignmentId, id))
    .orderBy(asc(submissions.createdAt));
  return { ...row, rubric, essays };
}

export async function addPastedEssay(input: {
  assignmentId: string;
  studentName: string;
  essayText: string;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const studentName = input.studentName.trim();
  const essayText = input.essayText.trim();
  if (!studentName) return { ok: false, error: "The essay needs a student name." };
  if (studentName.length > 120) return { ok: false, error: "That name is too long." };
  if (essayText.length < 20) {
    return { ok: false, error: "Paste a little more of the essay before saving it." };
  }
  const id = randomUUID();
  await getDb().insert(submissions).values({
    id,
    assignmentId: input.assignmentId,
    studentName,
    essayText,
    sourceType: "paste",
    status: "received",
  });
  return { ok: true, id };
}

export async function addFileEssay(input: {
  assignmentId: string;
  studentName: string;
  essayText: string;
  fileKey: string;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const studentName = input.studentName.trim();
  if (!studentName) return { ok: false, error: "The essay needs a student name." };
  if (input.essayText.trim().length < 20) {
    return { ok: false, error: "Margin couldn’t find enough writing in that file." };
  }
  const id = randomUUID();
  await getDb().insert(submissions).values({
    id,
    assignmentId: input.assignmentId,
    studentName,
    essayText: input.essayText.trim(),
    sourceType: "file",
    fileKey: input.fileKey,
    status: "received",
  });
  return { ok: true, id };
}

export type Reading = {
  submission: typeof submissions.$inferSelect;
  assignmentTitle: string;
  prompt: string | null;
  rubric: RubricRecord | null;
  marks: (typeof grades.$inferSelect)[];
  notes: (typeof comments.$inferSelect)[];
};

export async function getReading(submissionId: string): Promise<Reading | null> {
  const db = getDb();
  const [submission] = await db
    .select()
    .from(submissions)
    .where(eq(submissions.id, submissionId))
    .limit(1);
  if (!submission) return null;
  const [assignment] = await db
    .select()
    .from(assignments)
    .where(eq(assignments.id, submission.assignmentId))
    .limit(1);
  if (!assignment) return null;
  const choice = resolveRubric(assignment);
  const rubric = choice.rubricId ? await getRubric(choice.rubricId) : null;
  const marks = await db
    .select()
    .from(grades)
    .where(eq(grades.submissionId, submissionId));
  const notes = await db
    .select()
    .from(comments)
    .where(eq(comments.submissionId, submissionId))
    .orderBy(asc(comments.createdAt));
  return {
    submission,
    assignmentTitle: assignment.title,
    prompt: assignment.prompt,
    rubric,
    marks,
    notes,
  };
}

export async function saveCriterionMark(input: {
  gradeId: string;
  finalMark: number;
  signedOff: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = getDb();
  const [grade] = await db
    .select()
    .from(grades)
    .where(eq(grades.id, input.gradeId))
    .limit(1);
  if (!grade) return { ok: false, error: "That line is no longer on the essay." };
  const [line] = await db
    .select({ points: criteria.points })
    .from(criteria)
    .where(eq(criteria.id, grade.criterionId))
    .limit(1);
  const max = Number(line?.points ?? input.finalMark);
  if (!Number.isFinite(input.finalMark) || input.finalMark < 0 || input.finalMark > max) {
    return { ok: false, error: `The mark needs to sit between 0 and ${max}.` };
  }
  await db
    .update(grades)
    .set({
      finalMark: Math.round(input.finalMark * 100) / 100,
      signedOff: input.signedOff,
      updatedAt: new Date(),
    })
    .where(eq(grades.id, grade.id));
  await refreshSubmissionStatus(grade.submissionId);
  return { ok: true };
}

export async function signOffEssay(submissionId: string): Promise<void> {
  const db = getDb();
  const rows = await db
    .select()
    .from(grades)
    .where(eq(grades.submissionId, submissionId));
  for (const row of rows) {
    await db
      .update(grades)
      .set({
        finalMark: row.finalMark ?? row.aiMark ?? 0,
        signedOff: true,
        updatedAt: new Date(),
      })
      .where(eq(grades.id, row.id));
  }
  await refreshSubmissionStatus(submissionId);
}

export async function addTeacherNote(input: {
  submissionId: string;
  text: string;
  anchoredPassage: string;
  criterionId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const text = input.text.trim();
  if (!text) return { ok: false, error: "Write the note before saving it." };
  if (text.length > 2000)
    return { ok: false, error: "That note is too long for the margin." };
  await getDb()
    .insert(comments)
    .values({
      id: randomUUID(),
      submissionId: input.submissionId,
      criterionId: input.criterionId || null,
      text,
      anchoredPassage: input.anchoredPassage.trim() || null,
      author: "teacher",
    });
  return { ok: true };
}

export async function applyEssayMarks(input: {
  submissionId: string;
  marks: CriterionMark[];
}): Promise<void> {
  const db = getDb();
  const existing = await db
    .select()
    .from(grades)
    .where(eq(grades.submissionId, input.submissionId));
  for (const mark of input.marks) {
    const current = existing.find((row) => row.criterionId === mark.criterionId);
    if (current) {
      await db
        .update(grades)
        .set({
          aiMark: mark.mark,
          evidenceQuotes: mark.evidence,
          confidence: mark.confidence,
          finalMark: current.signedOff ? current.finalMark : mark.mark,
          updatedAt: new Date(),
        })
        .where(eq(grades.id, current.id));
    } else {
      await db.insert(grades).values({
        id: randomUUID(),
        submissionId: input.submissionId,
        criterionId: mark.criterionId,
        aiMark: mark.mark,
        finalMark: mark.mark,
        evidenceQuotes: mark.evidence,
        confidence: mark.confidence,
        signedOff: false,
      });
    }
  }
  await db
    .delete(comments)
    .where(and(eq(comments.submissionId, input.submissionId), eq(comments.author, "ai")));
  const notes = input.marks.filter((mark) => mark.note);
  if (notes.length > 0) {
    await db.insert(comments).values(
      notes.map((mark) => ({
        id: randomUUID(),
        submissionId: input.submissionId,
        criterionId: mark.criterionId,
        text: mark.note,
        anchoredPassage: mark.evidence[0] ?? null,
        author: "ai",
      })),
    );
  }
  await db
    .update(submissions)
    .set({ status: "marked", updatedAt: new Date() })
    .where(eq(submissions.id, input.submissionId));
  await refreshSubmissionStatus(input.submissionId);
}

async function refreshSubmissionStatus(submissionId: string) {
  const db = getDb();
  const [submission] = await db
    .select()
    .from(submissions)
    .where(eq(submissions.id, submissionId))
    .limit(1);
  if (!submission) return;
  const [assignment] = await db
    .select()
    .from(assignments)
    .where(eq(assignments.id, submission.assignmentId))
    .limit(1);
  const rubricId = assignment ? resolveRubric(assignment).rubricId : null;
  const lines = rubricId
    ? await db
        .select({ id: criteria.id })
        .from(criteria)
        .where(eq(criteria.rubricId, rubricId))
    : [];
  const marks = await db
    .select()
    .from(grades)
    .where(eq(grades.submissionId, submissionId));
  const signed =
    lines.length > 0 &&
    lines.every((line) =>
      marks.some((mark) => mark.criterionId === line.id && mark.signedOff),
    );
  const status = signed ? "signed" : marks.length > 0 ? "marked" : "received";
  await db
    .update(submissions)
    .set({ status, updatedAt: new Date() })
    .where(eq(submissions.id, submissionId));
}

export async function removeEssay(id: string): Promise<string | null> {
  const db = getDb();
  const [row] = await db
    .select({ assignmentId: submissions.assignmentId })
    .from(submissions)
    .where(eq(submissions.id, id))
    .limit(1);
  if (!row) return null;
  await db.delete(submissions).where(eq(submissions.id, id));
  return row.assignmentId;
}

export async function removeAssignment(id: string): Promise<void> {
  await getDb().delete(assignments).where(eq(assignments.id, id));
}
