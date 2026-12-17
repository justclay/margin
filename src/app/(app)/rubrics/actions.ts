"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { geminiClient } from "@/lib/ai/gemini";
import { recordAiRuns } from "@/lib/ai/record";
import { requireUser } from "@/lib/auth/current-user";
import { safeErrorMessage } from "@/lib/errors";
import { prepareRubricInput } from "@/lib/rubric/extract";
import { interpretRubric, RubricReadError } from "@/lib/rubric/parse";
import { classifyUpload } from "@/lib/rubric/filetype";
import {
  confirmRubric,
  createDraftRubric,
  createRubric,
  deleteRubric,
  duplicateRubric,
  updateRubric,
} from "@/lib/rubric/store";
import type { RubricPayload } from "@/lib/rubric/types";
import { buildUploadKey } from "@/lib/storage/key";
import { removeUpload, saveUpload } from "@/lib/storage";
import { ensureSettings } from "@/lib/settings";

const MAX_BYTES = 15 * 1024 * 1024;

function rethrow(error: unknown): never {
  unstable_rethrow(error);
  throw error;
}

export async function createRubricAction(
  payload: RubricPayload,
): Promise<{ error: string } | void> {
  const user = await requireUser();
  try {
    const result = await createRubric({ ...payload, userId: user.id });
    if (!result.ok) return { error: result.error };
    redirect(`/rubrics/${result.id}?saved=1`);
  } catch (error) {
    rethrow(error);
  }
}

export async function updateRubricAction(
  payload: RubricPayload,
): Promise<{ error: string } | void> {
  await requireUser();
  if (!payload.id || !z.uuid().safeParse(payload.id).success)
    return { error: "That rubric is not on the shelf." };
  try {
    const result = await updateRubric({
      id: payload.id,
      name: payload.name,
      criteria: payload.criteria,
    });
    if (!result.ok) return { error: result.error };
    redirect(`/rubrics/${payload.id}?saved=1`);
  } catch (error) {
    rethrow(error);
  }
}

export async function confirmRubricAction(
  payload: RubricPayload,
): Promise<{ error: string } | void> {
  await requireUser();
  if (!payload.id || !z.uuid().safeParse(payload.id).success)
    return { error: "That reading is no longer waiting." };
  try {
    const result = await confirmRubric({
      id: payload.id,
      name: payload.name,
      criteria: payload.criteria,
      assignmentTitle: payload.assignmentTitle ?? "",
    });
    if (!result.ok) return { error: result.error };
    redirect(`/rubrics/${payload.id}?saved=1`);
  } catch (error) {
    rethrow(error);
  }
}

export async function duplicateRubricAction(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!z.uuid().safeParse(id).success) redirect("/rubrics");
  const result = await duplicateRubric(id, user.id);
  if (!result.ok) redirect("/rubrics");
  redirect(`/rubrics/${result.id}`);
}

export async function deleteRubricAction(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!z.uuid().safeParse(id).success) redirect("/rubrics");
  await deleteRubric(id);
  redirect("/rubrics");
}

export type UploadState = { error: string };

export async function uploadRubricAction(
  _state: UploadState,
  formData: FormData,
): Promise<UploadState> {
  const user = await requireUser();
  const value = formData.get("file");
  if (!(value instanceof File) || value.size === 0) {
    return { error: "Choose a rubric file first." };
  }
  if (value.size > MAX_BYTES) {
    return {
      error:
        "That file is over 15 MB. Try a smaller export, or a photo of just the rubric.",
    };
  }
  const filename = value.name || "rubric";
  const mime = value.type || "application/octet-stream";
  if (!classifyUpload(filename, mime)) {
    return {
      error:
        "Margin can read a PDF, a .docx, a plain text file, or a JPG, PNG, or HEIC photo.",
    };
  }
  if (!process.env.GEMINI_API_KEY?.trim()) {
    return {
      error:
        "Margin has no reading key yet, so it can’t read a file. You can still write the rubric by hand.",
    };
  }

  const hintName = String(formData.get("name") ?? "").trim();
  const assignmentTitle = String(formData.get("assignmentTitle") ?? "").trim();
  const data = Buffer.from(await value.arrayBuffer());
  let storedKey: string | null = null;

  try {
    const prepared = await prepareRubricInput({ filename, mime, data });
    const settings = await ensureSettings();
    const ai = geminiClient(settings.provider === "gemini" ? settings.model : undefined);
    const interpreted = await interpretRubric(ai, prepared, hintName);
    await recordAiRuns(user.id, interpreted.runs);
    storedKey = buildUploadKey(filename);
    await saveUpload(storedKey, data, mime || "application/octet-stream");
    const draft = await createDraftRubric({
      name: interpreted.rubric.name,
      criteria: interpreted.rubric.criteria,
      userId: user.id,
      fileKey: storedKey,
      fileName: filename,
      fileMime: mime || "application/octet-stream",
      assignmentTitle,
    });
    if (!draft.ok) {
      await removeUpload(storedKey);
      return { error: draft.error };
    }
    redirect(`/rubrics/${draft.id}/confirm`);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof RubricReadError) {
      await recordAiRuns(user.id, error.runs);
    }
    if (storedKey) await removeUpload(storedKey);
    console.error(safeErrorMessage(error));
    if (error instanceof RubricReadError) return { error: error.message };
    if (
      error instanceof Error &&
      /couldn’t find words|empty|Margin can read/.test(error.message)
    ) {
      return { error: error.message };
    }
    return {
      error:
        "Margin couldn’t read that file. Try another copy, or write the rubric by hand.",
    };
  }
}
