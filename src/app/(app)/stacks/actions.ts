"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import { makeFairCopy } from "@/lib/faircopy/run";
import { gradeThisEssay } from "@/lib/grading/run";
import { geminiConfigured } from "@/lib/env";
import { stackIsFinished } from "@/lib/review/finish";
import { nextUnsignedEssay } from "@/lib/review/rail";
import { ingestRubricFile } from "@/lib/rubric/ingest";
import { listRubrics } from "@/lib/rubric/store";
import {
  addCsvHandIn,
  addPastedEssay,
  addSplitPdf,
  addUploadedEssay,
  addZipHandIn,
} from "@/lib/stack/intake";
import { previewZipHandIn } from "@/lib/handin/zip";
import { markRetryFailed, savePdfChoices } from "@/lib/return/status";
import {
  addNote,
  approveFairCopy,
  attachShelfRubric,
  clearSignOff,
  createStack,
  deleteStack,
  loadSampleStack,
  removeNote,
  removeSubmission,
  saveFairCopy,
  saveFinalMarks,
  saveOverall,
  signOffEssay,
  updateNote,
  getSubmission,
  listStackEssays,
} from "@/lib/stack/store";
import type { VoiceLength, VoiceTone } from "@/lib/stack/voice";

export type FormState = { error: string; warning: string };

function toneOf(value: string): VoiceTone {
  if (value === "direct" || value === "plain") return value;
  return "kind";
}

function lengthOf(value: string): VoiceLength {
  if (value === "brief" || value === "generous") return value;
  return "medium";
}

function stackIdOf(value: FormDataEntryValue | null): string | null {
  const id = String(value ?? "");
  return z.uuid().safeParse(id).success ? id : null;
}

export async function createStackAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return { error: "Give the stack a title.", warning: "" };
  if (title.length > 180)
    return { error: "Keep the title under 180 characters.", warning: "" };
  const prompt = String(formData.get("prompt") ?? "")
    .trim()
    .slice(0, 8000);
  const voiceTone = toneOf(String(formData.get("voiceTone") ?? ""));
  const voiceLength = lengthOf(String(formData.get("voiceLength") ?? ""));
  const nameVeil = formData.get("nameVeil") === "on";
  const file = formData.get("rubricFile");

  if (file instanceof File && file.size > 0) {
    const id = await createStack({
      title,
      prompt,
      userId: user.id,
      voiceTone,
      voiceLength,
      nameVeil,
    });
    const read = await ingestRubricFile({
      userId: user.id,
      filename: file.name || "rubric",
      mime: file.type || "application/octet-stream",
      data: Buffer.from(await file.arrayBuffer()),
      hintName: String(formData.get("rubricName") ?? "").trim(),
      assignmentTitle: title,
    });
    if (!read.ok) {
      await deleteStack(id);
      return { error: read.error, warning: "" };
    }
    redirect(`/rubrics/${read.id}/confirm?stack=${id}`);
  }

  const rubricId = String(formData.get("rubricId") ?? "");
  if (!z.uuid().safeParse(rubricId).success) {
    return { error: "Choose a rubric from the shelf, or upload one.", warning: "" };
  }
  const rubrics = await listRubrics();
  const rubric = rubrics.find((item) => item.id === rubricId && item.status === "ready");
  if (!rubric) return { error: "That rubric is not on the shelf.", warning: "" };
  const id = await createStack({
    title,
    prompt,
    userId: user.id,
    voiceTone,
    voiceLength,
    nameVeil,
    shelfRubricId: rubric.id,
  });
  redirect(`/stacks/${id}`);
}

export async function loadSampleAction() {
  const user = await requireUser();
  const sample = await loadSampleStack(user.id);
  redirect(`/stacks/${sample.id}`);
}

export async function attachRubricAction(formData: FormData) {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  const rubricId = String(formData.get("rubricId") ?? "");
  if (!stackId || !z.uuid().safeParse(rubricId).success) redirect("/stack");
  const result = await attachShelfRubric(stackId, rubricId);
  if (!result.ok)
    redirect(`/stacks/${stackId}?error=${encodeURIComponent(result.error)}`);
  redirect(`/stacks/${stackId}`);
}

export async function pasteEssayAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  if (!stackId) return { error: "That stack is no longer on the desk.", warning: "" };
  const result = await addPastedEssay({
    stackId,
    studentName: String(formData.get("studentName") ?? ""),
    text: String(formData.get("text") ?? ""),
  });
  if (!result.ok) return { error: result.error, warning: "" };
  redirect(`/stacks/${stackId}`);
}

export async function uploadEssayAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  if (!stackId) return { error: "That stack is no longer on the desk.", warning: "" };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a file first.", warning: "" };
  }
  const result = await addUploadedEssay({
    stackId,
    studentName: String(formData.get("studentName") ?? ""),
    filename: file.name || "essay",
    mime: file.type || "application/octet-stream",
    data: Buffer.from(await file.arrayBuffer()),
  });
  if (!result.ok) return { error: result.error, warning: "" };
  redirect(`/stacks/${stackId}`);
}

export async function splitPdfAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  if (!stackId) return { error: "That stack is no longer on the desk.", warning: "" };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose the PDF that holds more than one essay.", warning: "" };
  }
  const result = await addSplitPdf({
    stackId,
    filename: file.name || "essays.pdf",
    mime: file.type || "application/pdf",
    data: Buffer.from(await file.arrayBuffer()),
    plan: String(formData.get("plan") ?? ""),
  });
  if (!result.ok) return { error: result.error, warning: "" };
  if (result.warning) {
    redirect(`/stacks/${stackId}?notice=${encodeURIComponent(result.warning)}`);
  }
  redirect(`/stacks/${stackId}`);
}

export async function csvHandInAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  if (!stackId) return { error: "That stack is no longer on the desk.", warning: "" };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a CSV of student names and essays.", warning: "" };
  }
  const result = await addCsvHandIn({
    stackId,
    csvText: Buffer.from(await file.arrayBuffer()).toString("utf8"),
  });
  if (!result.ok) return { error: result.error, warning: "" };
  redirect(`/stacks/${stackId}`);
}

export async function zipPreviewAction(
  _state: FormState & {
    items?: { filename: string; suggestedName: string }[];
    zipBase64?: string;
  },
  formData: FormData,
): Promise<
  FormState & {
    items?: { filename: string; suggestedName: string }[];
    zipBase64?: string;
  }
> {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  if (!stackId) return { error: "That stack is no longer on the desk.", warning: "" };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a ZIP of student essays.", warning: "" };
  }
  const data = Buffer.from(await file.arrayBuffer());
  const preview = previewZipHandIn(data);
  if (!preview.ok) return { error: preview.error, warning: "" };
  return {
    error: "",
    warning: "",
    items: preview.items.map((item) => ({
      filename: item.filename,
      suggestedName: item.suggestedName,
    })),
    zipBase64: data.toString("base64"),
  };
}

export async function zipHandInAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  if (!stackId) return { error: "That stack is no longer on the desk.", warning: "" };
  const zipBase64 = String(formData.get("zipBase64") ?? "");
  if (!zipBase64) return { error: "Choose the ZIP again.", warning: "" };
  const names: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("name:")) names[key.slice("name:".length)] = String(value);
  }
  const result = await addZipHandIn({
    stackId,
    data: Buffer.from(zipBase64, "base64"),
    names,
  });
  if (!result.ok) return { error: result.error, warning: "" };
  redirect(`/stacks/${stackId}`);
}

export async function saveReturnPdfAction(formData: FormData) {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  if (!stackId) redirect("/stack");
  const includePdf = formData.get("includePdf") === "on";
  await savePdfChoices({ stackId, includePdf });
  redirect(`/stacks/${stackId}/return`);
}

export async function retryFailedReturnsAction(formData: FormData) {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  if (!stackId) redirect("/stack");
  await markRetryFailed(stackId);
  redirect(
    `/stacks/${stackId}/return?notice=${encodeURIComponent("Failed returns are ready to try again.")}`,
  );
}

export async function removeEssayAction(formData: FormData) {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  const essayId = stackIdOf(formData.get("essayId"));
  if (!stackId || !essayId) redirect("/stack");
  const essay = await getSubmission(essayId);
  if (essay && essay.assignmentId === stackId) await removeSubmission(essayId);
  redirect(`/stacks/${stackId}`);
}

function essayPath(stackId: string, essayId: string, suffix = "") {
  return `/stacks/${stackId}/essays/${essayId}${suffix}`;
}

export async function saveMarksAction(formData: FormData) {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  const essayId = stackIdOf(formData.get("essayId"));
  if (!stackId || !essayId) redirect("/stack");
  const marks = [...formData.entries()]
    .filter(([key]) => key.startsWith("mark:"))
    .flatMap(([key, value]) => {
      const raw = String(value).trim();
      if (!raw) return [];
      const finalMark = Number(raw);
      const criterionId = key.slice("mark:".length);
      if (!z.uuid().safeParse(criterionId).success || !Number.isFinite(finalMark))
        return [];
      return [{ criterionId, finalMark }];
    });
  const result = await saveFinalMarks({ submissionId: essayId, marks });
  if (!result.ok)
    redirect(`${essayPath(stackId, essayId)}?error=${encodeURIComponent(result.error)}`);
  redirect(`${essayPath(stackId, essayId)}?saved=1`);
}

export async function signOffAction(formData: FormData) {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  const essayId = stackIdOf(formData.get("essayId"));
  if (!stackId || !essayId) redirect("/stack");
  const result = await signOffEssay(essayId);
  if (!result.ok)
    redirect(`${essayPath(stackId, essayId)}?error=${encodeURIComponent(result.error)}`);
  const essays = (await listStackEssays(stackId)).map((essay) => ({
    id: essay.id,
    studentName: essay.studentName,
    status: essay.status,
    secondLook: essay.secondLook,
  }));
  if (stackIsFinished(essays)) redirect(`/stacks/${stackId}/finished`);
  const next = nextUnsignedEssay(essays, essayId);
  redirect(next ? essayPath(stackId, next.id) : essayPath(stackId, essayId));
}

export async function clearSignOffAction(formData: FormData) {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  const essayId = stackIdOf(formData.get("essayId"));
  if (!stackId || !essayId) redirect("/stack");
  await clearSignOff(essayId);
  redirect(essayPath(stackId, essayId));
}

export async function saveOverallAction(formData: FormData) {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  const essayId = stackIdOf(formData.get("essayId"));
  if (!stackId || !essayId) redirect("/stack");
  await saveOverall(essayId, String(formData.get("overall") ?? ""));
  redirect(`${essayPath(stackId, essayId)}?saved=1`);
}

export async function addNoteAction(formData: FormData) {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  const essayId = stackIdOf(formData.get("essayId"));
  if (!stackId || !essayId) redirect("/stack");
  const criterion = String(formData.get("criterionId") ?? "");
  const result = await addNote({
    submissionId: essayId,
    text: String(formData.get("text") ?? ""),
    passage: String(formData.get("passage") ?? ""),
    criterionId: z.uuid().safeParse(criterion).success ? criterion : null,
  });
  if (!result.ok)
    redirect(`${essayPath(stackId, essayId)}?error=${encodeURIComponent(result.error)}`);
  redirect(`${essayPath(stackId, essayId)}?saved=1`);
}

export async function updateNoteAction(formData: FormData) {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  const essayId = stackIdOf(formData.get("essayId"));
  const noteId = stackIdOf(formData.get("noteId"));
  if (!stackId || !essayId || !noteId) redirect("/stack");
  const result = await updateNote(noteId, String(formData.get("text") ?? ""));
  if (!result.ok)
    redirect(`${essayPath(stackId, essayId)}?error=${encodeURIComponent(result.error)}`);
  redirect(`${essayPath(stackId, essayId)}?saved=1`);
}

export async function removeNoteAction(formData: FormData) {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  const essayId = stackIdOf(formData.get("essayId"));
  const noteId = stackIdOf(formData.get("noteId"));
  if (!stackId || !essayId || !noteId) redirect("/stack");
  await removeNote(noteId);
  redirect(essayPath(stackId, essayId));
}

export async function saveFairCopyAction(formData: FormData) {
  await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  const essayId = stackIdOf(formData.get("essayId"));
  if (!stackId || !essayId) redirect("/stack");
  const result = await saveFairCopy(essayId, String(formData.get("transcript") ?? ""));
  const path = essayPath(stackId, essayId, "/fair-copy");
  if (!result.ok) redirect(`${path}?error=${encodeURIComponent(result.error)}`);
  redirect(`${path}?saved=1`);
}

export async function approveFairCopyAction(formData: FormData) {
  const user = await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  const essayId = stackIdOf(formData.get("essayId"));
  if (!stackId || !essayId) redirect("/stack");
  const result = await approveFairCopy(essayId, String(formData.get("transcript") ?? ""));
  if (!result.ok) {
    redirect(
      `${essayPath(stackId, essayId, "/fair-copy")}?error=${encodeURIComponent(result.error)}`,
    );
  }
  if (geminiConfigured()) {
    await gradeThisEssay({ stackId, submissionId: essayId, userId: user.id });
  }
  redirect(essayPath(stackId, essayId));
}

export async function transcribeAction(formData: FormData) {
  const user = await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  const essayId = stackIdOf(formData.get("essayId"));
  if (!stackId || !essayId) redirect("/stack");
  const result = await makeFairCopy({ submissionId: essayId, userId: user.id });
  const path = essayPath(stackId, essayId, "/fair-copy");
  if (!result.ok) redirect(`${path}?error=${encodeURIComponent(result.error)}`);
  redirect(`${path}?saved=1`);
}

export async function gradeEssayAction(formData: FormData) {
  const user = await requireUser();
  const stackId = stackIdOf(formData.get("stackId"));
  const essayId = stackIdOf(formData.get("essayId"));
  if (!stackId || !essayId) redirect("/stack");
  const result = await gradeThisEssay({
    stackId,
    submissionId: essayId,
    userId: user.id,
  });
  if (!result.ok)
    redirect(`${essayPath(stackId, essayId)}?error=${encodeURIComponent(result.error)}`);
  redirect(`${essayPath(stackId, essayId)}?saved=1`);
}
