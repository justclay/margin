"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import { ingestRubricFile } from "@/lib/rubric/ingest";
import {
  confirmRubric,
  createRubric,
  deleteRubric,
  duplicateRubric,
  updateRubric,
} from "@/lib/rubric/store";
import type { RubricPayload } from "@/lib/rubric/types";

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
    const stackId =
      payload.stackId && z.uuid().safeParse(payload.stackId).success
        ? payload.stackId
        : undefined;
    const result = await confirmRubric({
      id: payload.id,
      name: payload.name,
      criteria: payload.criteria,
      assignmentTitle: payload.assignmentTitle ?? "",
      stackId,
    });
    if (!result.ok) return { error: result.error };
    if (stackId) redirect(`/stacks/${stackId}`);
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
  const result = await ingestRubricFile({
    userId: user.id,
    filename: value.name || "rubric",
    mime: value.type || "application/octet-stream",
    data: Buffer.from(await value.arrayBuffer()),
    hintName: String(formData.get("name") ?? "").trim(),
    assignmentTitle: String(formData.get("assignmentTitle") ?? "").trim(),
  });
  if (!result.ok) return { error: result.error };
  redirect(`/rubrics/${result.id}/confirm`);
}
