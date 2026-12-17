"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { recordAiRuns } from "@/lib/ai/record";
import { geminiClient } from "@/lib/ai/gemini";
import { requireUser } from "@/lib/auth/current-user";
import { essayTextFromFile } from "@/lib/essay/extract";
import { readEssay, EssayReadError } from "@/lib/grading/read";
import { veilEssay } from "@/lib/grading/text";
import { safeErrorMessage } from "@/lib/errors";
import { classifyUpload } from "@/lib/rubric/filetype";
import { ensureSettings } from "@/lib/settings";
import {
  addFileEssay,
  addPastedEssay,
  addTeacherNote,
  applyEssayMarks,
  createAssignment,
  getReading,
  removeAssignment,
  removeEssay,
  saveCriterionMark,
  signOffEssay,
} from "@/lib/stack/store";
import { buildUploadKey } from "@/lib/storage/key";
import { saveUpload } from "@/lib/storage";

function isId(value: string): boolean {
  return z.uuid().safeParse(value).success;
}

export async function createAssignmentAction(formData: FormData) {
  await requireUser();
  const result = await createAssignment({
    title: String(formData.get("title") ?? ""),
    prompt: String(formData.get("prompt") ?? ""),
    rubricId: String(formData.get("rubricId") ?? ""),
  });
  if (!result.ok) redirect(`/stack/new?error=${encodeURIComponent(result.error)}`);
  redirect(`/stack/${result.id}`);
}

export async function removeAssignmentAction(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  if (isId(id)) await removeAssignment(id);
  redirect("/stack");
}

export async function addEssayAction(
  _state: { error: string },
  formData: FormData,
): Promise<{ error: string }> {
  await requireUser();
  const assignmentId = String(formData.get("assignmentId") ?? "");
  if (!isId(assignmentId)) return { error: "That assignment is not on the desk." };
  const studentName = String(formData.get("studentName") ?? "");
  const pasted = String(formData.get("essay") ?? "");
  const file = formData.get("file");

  try {
    if (file instanceof File && file.size > 0) {
      if (file.size > 15 * 1024 * 1024) {
        return { error: "That file is over 15 MB." };
      }
      const filename = file.name || "essay.txt";
      const mime = file.type || "application/octet-stream";
      if (!classifyUpload(filename, mime) || classifyUpload(filename, mime) === "image") {
        return {
          error:
            "For an essay, use a .txt, .docx, or PDF with a text layer. Or paste it.",
        };
      }
      const data = Buffer.from(await file.arrayBuffer());
      const essayText = await essayTextFromFile({ filename, mime, data });
      const fileKey = buildUploadKey(filename);
      await saveUpload(fileKey, data, mime);
      const saved = await addFileEssay({ assignmentId, studentName, essayText, fileKey });
      if (!saved.ok) return { error: saved.error };
      redirect(`/stack/${assignmentId}/read/${saved.id}`);
    }
    const saved = await addPastedEssay({ assignmentId, studentName, essayText: pasted });
    if (!saved.ok) return { error: saved.error };
    redirect(`/stack/${assignmentId}/read/${saved.id}`);
  } catch (error) {
    unstable_rethrow(error);
    console.error(safeErrorMessage(error));
    return {
      error: error instanceof Error ? error.message : "That essay didn’t save.",
    };
  }
}

export async function removeEssayAction(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  const assignmentId = isId(id) ? await removeEssay(id) : null;
  redirect(assignmentId ? `/stack/${assignmentId}` : "/stack");
}

export async function readEssayAction(formData: FormData) {
  const user = await requireUser();
  const submissionId = String(formData.get("id") ?? "");
  if (!isId(submissionId)) redirect("/stack");
  const reading = await getReading(submissionId);
  if (!reading) redirect("/stack");
  const back = `/stack/${reading.submission.assignmentId}/read/${submissionId}`;
  if (!reading.rubric || reading.rubric.criteria.length === 0) {
    redirect(
      `${back}?error=${encodeURIComponent("Choose a rubric for this assignment before reading.")}`,
    );
  }
  if (!reading.submission.essayText) {
    redirect(`${back}?error=${encodeURIComponent("This essay has no text to read.")}`);
  }
  if (!process.env.GEMINI_API_KEY?.trim()) {
    redirect(
      `${back}?error=${encodeURIComponent("Margin has no reading key yet, so it can’t mark the essay. You can still write notes yourself.")}`,
    );
  }
  try {
    const settings = await ensureSettings();
    const essay = veilEssay(
      reading.submission.essayText,
      reading.submission.studentName,
      settings.nameVeil,
    );
    const ai = geminiClient(settings.model);
    const result = await readEssay(ai, {
      guide: reading.rubric.criteria
        .map((line) => ({
          id: line.id ?? "",
          name: line.name,
          points: line.points,
          levels: line.levels,
        }))
        .filter((line) => line.id),
      essay,
      prompt: reading.prompt,
      voice: settings.voice,
    });
    await recordAiRuns(user.id, result.runs);
    await applyEssayMarks({ submissionId, marks: result.marks });
    redirect(back);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof EssayReadError) await recordAiRuns(user.id, error.runs);
    console.error(safeErrorMessage(error));
    const message =
      error instanceof EssayReadError
        ? error.message
        : "Margin couldn’t read that essay. You can still write the marks yourself.";
    redirect(`${back}?error=${encodeURIComponent(message)}`);
  }
}

export async function saveMarkAction(formData: FormData) {
  await requireUser();
  const gradeId = String(formData.get("gradeId") ?? "");
  const submissionId = String(formData.get("submissionId") ?? "");
  const finalMark = Number(formData.get("finalMark"));
  const signedOff = formData.get("signedOff") === "on";
  if (isId(gradeId)) {
    await saveCriterionMark({ gradeId, finalMark, signedOff });
  }
  if (isId(submissionId)) {
    const reading = await getReading(submissionId);
    if (reading)
      redirect(`/stack/${reading.submission.assignmentId}/read/${submissionId}`);
  }
  redirect("/stack");
}

export async function signOffEssayAction(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  if (isId(id)) {
    await signOffEssay(id);
    const reading = await getReading(id);
    if (reading) redirect(`/stack/${reading.submission.assignmentId}/read/${id}`);
  }
  redirect("/stack");
}

export async function addNoteAction(formData: FormData) {
  await requireUser();
  const submissionId = String(formData.get("submissionId") ?? "");
  if (!isId(submissionId)) redirect("/stack");
  const result = await addTeacherNote({
    submissionId,
    text: String(formData.get("text") ?? ""),
    anchoredPassage: String(formData.get("anchoredPassage") ?? ""),
    criterionId: String(formData.get("criterionId") ?? ""),
  });
  const reading = await getReading(submissionId);
  const base = reading
    ? `/stack/${reading.submission.assignmentId}/read/${submissionId}`
    : "/stack";
  if (!result.ok) redirect(`${base}?error=${encodeURIComponent(result.error)}`);
  redirect(base);
}
