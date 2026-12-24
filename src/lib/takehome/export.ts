import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  assignments,
  comments,
  criteria,
  grades,
  rubrics,
  submissions,
} from "@/lib/db/schema";
import { toCsv } from "@/lib/handin/csv";
import { sumFinalMarks } from "@/lib/marks/sum";
import { resolveRubric } from "@/lib/rubric/priority";
import { feedbackPdfForEssay } from "@/lib/return/load-pdf";
import { takeHomeZipName } from "@/lib/return/filename";
import { writeZip } from "@/lib/zip/archive";

export async function canvasGradebookCsv(stackId: string): Promise<string | null> {
  const loaded = await loadExport(stackId);
  if (!loaded) return null;
  const assignmentHeader = loaded.stack.canvasAssignmentId
    ? `${loaded.stack.title} (${loaded.stack.canvasAssignmentId})`
    : loaded.stack.title;
  const possible =
    loaded.stack.pointsPossible ??
    loaded.lines.reduce((sum, line) => sum + line.points, 0);
  const rows: string[][] = [
    ["Student", "ID", "SIS User ID", "SIS Login ID", "Section", assignmentHeader],
    ["    Points Possible", "", "", "", "", String(possible || "")],
  ];
  for (const essay of loaded.essays) {
    const signed = Boolean(essay.signedOffAt) || essay.status === "signed_off";
    const total = signed ? sumFinalMarks(essay.marks) : null;
    rows.push([
      essay.studentName,
      essay.canvasUserId ?? "",
      "",
      "",
      "",
      total == null ? "" : String(total),
    ]);
  }
  return toCsv(rows);
}

export async function scoreSheetCsv(stackId: string): Promise<string | null> {
  const loaded = await loadExport(stackId);
  if (!loaded) return null;
  const header = [
    "Student",
    "Canvas user id",
    "Status",
    ...loaded.lines.map((line) => line.name),
    "Total",
    "Overall note",
  ];
  const rows = [header];
  for (const essay of loaded.essays) {
    const signed = Boolean(essay.signedOffAt) || essay.status === "signed_off";
    const marks = loaded.lines.map((line) => {
      const mark = essay.marks.find((row) => row.criterionId === line.id);
      return mark?.finalMark == null ? "" : String(mark.finalMark);
    });
    const total = signed ? sumFinalMarks(essay.marks) : null;
    rows.push([
      essay.studentName,
      essay.canvasUserId ?? "",
      signed ? "Signed off" : essay.status,
      ...marks,
      total == null ? "" : String(total),
      essay.overallNote ?? "",
    ]);
  }
  return toCsv(rows);
}

export async function stackBackupJson(stackId: string): Promise<unknown | null> {
  const loaded = await loadExport(stackId);
  if (!loaded) return null;
  return {
    assignment: {
      id: loaded.stack.id,
      title: loaded.stack.title,
      prompt: loaded.stack.prompt,
      canvasDomain: loaded.stack.canvasDomain,
      canvasCourseId: loaded.stack.canvasCourseId,
      canvasAssignmentId: loaded.stack.canvasAssignmentId,
      pointsPossible: loaded.stack.pointsPossible,
      postingPolicy: loaded.stack.postingPolicy,
      canvasPostManually: loaded.stack.canvasPostManually,
      voiceTone: loaded.stack.voiceTone,
      voiceLength: loaded.stack.voiceLength,
      nameVeil: loaded.stack.nameVeil,
    },
    rubric: loaded.rubric
      ? {
          id: loaded.rubric.id,
          name: loaded.rubric.name,
          source: loaded.rubric.source,
          criteria: loaded.lines,
        }
      : null,
    submissions: loaded.essays.map((essay) => ({
      id: essay.id,
      studentName: essay.studentName,
      canvasUserId: essay.canvasUserId,
      status: essay.status,
      signedOffAt: essay.signedOffAt,
      essayText: essay.essayText,
      overallNote: essay.overallNote,
      returnStatus: essay.returnStatus,
      returnedAt: essay.returnedAt,
      returnedGrade: essay.returnedGrade,
      marks: essay.marks,
      notes: essay.notes,
    })),
  };
}

export async function signedOffPdfZip(
  stackId: string,
): Promise<{ bytes: Buffer; filename: string } | null> {
  const loaded = await loadExport(stackId);
  if (!loaded) return null;
  const entries = [];
  for (const essay of loaded.essays) {
    const signed = Boolean(essay.signedOffAt) || essay.status === "signed_off";
    if (!signed) continue;
    const pdf = await feedbackPdfForEssay({
      stackId,
      submissionId: essay.id,
    });
    if (!pdf.ok) continue;
    entries.push({ name: pdf.filename, data: Buffer.from(pdf.bytes) });
  }
  return {
    bytes: writeZip(entries),
    filename: takeHomeZipName(loaded.stack.title),
  };
}

async function loadExport(stackId: string) {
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
  const ids = essayRows.map((row) => row.id);
  const markRows =
    ids.length === 0
      ? []
      : await db.select().from(grades).where(inArray(grades.submissionId, ids));
  const noteRows =
    ids.length === 0
      ? []
      : await db.select().from(comments).where(inArray(comments.submissionId, ids));
  const rubricId = resolveRubric(stack).rubricId;
  const rubric = rubricId
    ? (await db.select().from(rubrics).where(eq(rubrics.id, rubricId)).limit(1))[0]
    : null;
  const lines = rubricId
    ? await db
        .select()
        .from(criteria)
        .where(eq(criteria.rubricId, rubricId))
        .orderBy(asc(criteria.sortOrder))
    : [];
  return {
    stack,
    rubric: rubric ?? null,
    lines: lines.map((line) => ({
      id: line.id,
      name: line.name,
      points: line.points,
      canvasCriterionId: line.canvasCriterionId,
    })),
    essays: essayRows.map((essay) => ({
      ...essay,
      marks: markRows
        .filter((mark) => mark.submissionId === essay.id)
        .map((mark) => ({
          criterionId: mark.criterionId,
          aiMark: mark.aiMark,
          finalMark: mark.finalMark,
        })),
      notes: noteRows
        .filter((note) => note.submissionId === essay.id)
        .map((note) => ({
          criterionId: note.criterionId,
          text: note.text,
          passage: note.anchoredPassage,
          author: note.author,
        })),
    })),
  };
}

export async function stackExists(stackId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: assignments.id })
    .from(assignments)
    .where(and(eq(assignments.id, stackId)))
    .limit(1);
  return Boolean(row);
}
