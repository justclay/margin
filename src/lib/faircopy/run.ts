import { geminiClient } from "@/lib/ai/gemini";
import { recordAiRuns } from "@/lib/ai/record";
import type { AiClient } from "@/lib/ai/types";
import { pagesForTranscription } from "@/lib/faircopy/pages";
import { transcribePages } from "@/lib/faircopy/transcribe";
import { geminiConfigured } from "@/lib/env";
import { ensureSettings } from "@/lib/settings";
import { readUpload } from "@/lib/storage";
import { getSubmission, saveTranscript, touchStack } from "@/lib/stack/store";
import { getDb } from "@/lib/db";
import { submissions } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function makeFairCopy(input: {
  submissionId: string;
  userId: string;
  client?: AiClient;
  sleep?: (ms: number) => Promise<void>;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const essay = await getSubmission(input.submissionId);
  if (!essay?.fileKey) {
    return { ok: false, error: "There is no file stored for this hand-in." };
  }
  const bytes = await readUpload(essay.fileKey);
  if (!bytes) return { ok: false, error: "The stored file could not be opened." };
  const client =
    input.client ??
    (geminiConfigured() ? geminiClient((await ensureSettings()).model) : null);
  if (!client) {
    return {
      ok: false,
      error:
        "A fair copy from the model needs GEMINI_API_KEY. You can still type the transcription.",
    };
  }

  const pages = await pagesForTranscription({
    filename: essay.fileName || "essay",
    mime: essay.fileMime || "application/octet-stream",
    data: bytes,
  });
  if (!pages.ok) {
    await flagUnreadable(input.submissionId, pages.note);
    return { ok: false, error: pages.note };
  }

  const result = await transcribePages({
    client,
    pages: pages.pages,
    filename: essay.fileName || "essay",
    note: pages.note,
    sleep: input.sleep,
  });
  await recordAiRuns(
    input.userId,
    result.runs.map((run) => ({
      ...run,
      kind: "fair_copy",
      assignmentId: essay.assignmentId,
      submissionId: essay.id,
    })),
  );
  if (!result.ok) return { ok: false, error: result.error };
  if (result.value.unreadable || !result.value.transcript.trim()) {
    const note = "No essay text could be read from this file.";
    await flagUnreadable(input.submissionId, note);
    return { ok: false, error: note };
  }
  await saveTranscript(
    input.submissionId,
    result.value.transcript.trim(),
    result.value.confidence,
    pages.note,
  );
  return { ok: true };
}

async function flagUnreadable(submissionId: string, note: string) {
  const essay = await getSubmission(submissionId);
  await getDb()
    .update(submissions)
    .set({
      status: "unreadable",
      fairCopy: null,
      essayText: null,
      intakeNote: note,
      updatedAt: new Date(),
    })
    .where(eq(submissions.id, submissionId));
  if (essay) await touchStack(essay.assignmentId);
}
