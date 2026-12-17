import { geminiClient } from "@/lib/ai/gemini";
import { recordAiRuns } from "@/lib/ai/record";
import { safeErrorMessage } from "@/lib/errors";
import { prepareRubricInput } from "@/lib/rubric/extract";
import { classifyUpload } from "@/lib/rubric/filetype";
import { interpretRubric, RubricReadError } from "@/lib/rubric/parse";
import { createDraftRubric } from "@/lib/rubric/store";
import { removeUpload, saveUpload } from "@/lib/storage";
import { buildUploadKey } from "@/lib/storage/key";
import { ensureSettings } from "@/lib/settings";

export const RUBRIC_MAX_BYTES = 15 * 1024 * 1024;

export async function ingestRubricFile(input: {
  userId: string;
  filename: string;
  mime: string;
  data: Buffer;
  hintName?: string;
  assignmentTitle?: string;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (input.data.length === 0) return { ok: false, error: "Choose a rubric file first." };
  if (input.data.length > RUBRIC_MAX_BYTES) {
    return {
      ok: false,
      error:
        "That file is over 15 MB. Try a smaller export, or a photo of just the rubric.",
    };
  }
  if (!classifyUpload(input.filename, input.mime)) {
    return {
      ok: false,
      error:
        "Margin can read a PDF, a .docx, a plain text file, or a JPG, PNG, WebP, or HEIC photo.",
    };
  }
  if (!process.env.GEMINI_API_KEY?.trim()) {
    return {
      ok: false,
      error:
        "Margin has no reading key yet, so it can’t read a file. You can still choose a rubric from the shelf.",
    };
  }

  let storedKey: string | null = null;
  try {
    const prepared = await prepareRubricInput({
      filename: input.filename,
      mime: input.mime,
      data: input.data,
    });
    const settings = await ensureSettings();
    const ai = geminiClient(settings.provider === "gemini" ? settings.model : undefined);
    const interpreted = await interpretRubric(ai, prepared, input.hintName);
    await recordAiRuns(input.userId, interpreted.runs);
    storedKey = buildUploadKey(input.filename);
    await saveUpload(storedKey, input.data, input.mime || "application/octet-stream");
    const draft = await createDraftRubric({
      name: interpreted.rubric.name,
      criteria: interpreted.rubric.criteria,
      userId: input.userId,
      fileKey: storedKey,
      fileName: input.filename,
      fileMime: input.mime || "application/octet-stream",
      assignmentTitle: input.assignmentTitle ?? "",
    });
    if (!draft.ok) {
      await removeUpload(storedKey);
      return { ok: false, error: draft.error };
    }
    return { ok: true, id: draft.id };
  } catch (error) {
    if (error instanceof RubricReadError) await recordAiRuns(input.userId, error.runs);
    if (storedKey) await removeUpload(storedKey);
    console.error(safeErrorMessage(error));
    if (error instanceof RubricReadError) return { ok: false, error: error.message };
    if (
      error instanceof Error &&
      /couldn’t find words|empty|Margin can read/.test(error.message)
    ) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error:
        "Margin couldn’t read that file. Try another copy, or write the rubric by hand.",
    };
  }
}
