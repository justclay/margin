import { AiError, type AiClient, type AiRunRecord } from "@/lib/ai/types";
import { toRun } from "@/lib/ai/gemini";
import type { PageImage } from "@/lib/faircopy/pages";
import { safeErrorMessage } from "@/lib/errors";

const SYSTEM = `You transcribe a student's handwritten or scanned essay for a private desk called Margin.
Write the words you can read, in reading order, including paragraphs.
Do not correct spelling, grammar, or word choice. Do not grade. Do not add a title, a summary, or a comment.
Where a word cannot be read, write [illegible].
Where you are unsure of a word, write [unclear: your best guess].
If a page is blank or has no essay, do not invent text.
Return JSON only: {"transcript": string, "confidence": number, "unreadable": boolean}
confidence is from 0 to 1. Set unreadable to true when there is no essay to read.`;

export type Transcript = {
  transcript: string;
  confidence: number;
  unreadable: boolean;
};

export async function transcribePages(input: {
  client: AiClient;
  pages: PageImage[];
  filename: string;
  note?: string | null;
  sleep?: (ms: number) => Promise<void>;
}): Promise<
  | { ok: true; value: Transcript; runs: AiRunRecord[] }
  | { ok: false; error: string; runs: AiRunRecord[] }
> {
  const sleep = input.sleep ?? defaultSleep;
  const runs: AiRunRecord[] = [];
  let correction = "";
  let lastError = "Margin couldn’t make a fair copy of that file.";

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await input.client.generate({
        system: SYSTEM,
        json: true,
        kind: "fair_copy",
        parts: [
          {
            type: "text",
            text: [
              `File name: ${input.filename}`,
              input.note ?? "",
              correction,
              "Transcribe the attached pages.",
            ]
              .filter(Boolean)
              .join("\n"),
          },
          ...input.pages.map((page) => ({
            type: "inline" as const,
            mimeType: page.mimeType,
            data: page.data,
          })),
        ],
      });
      const parsed = parseTranscript(response.text);
      if (parsed.ok) {
        runs.push(toRun(response, null, "fair_copy"));
        return { ok: true, value: parsed.value, runs };
      }
      runs.push(toRun(response, parsed.error, "fair_copy"));
      lastError = parsed.error;
      correction = `The previous JSON did not fit. ${parsed.error}`;
    } catch (error) {
      const run =
        error instanceof AiError
          ? { ...error.run, kind: "fair_copy" }
          : {
              kind: "fair_copy",
              model: "unknown",
              tokensIn: 0,
              tokensOut: 0,
              cost: 0,
              durationMs: 0,
              status: "error" as const,
              error: safeErrorMessage(error),
            };
      runs.push(run);
      lastError = error instanceof Error ? error.message : lastError;
      if (!(error instanceof AiError) || !isRetryable(error) || attempt === 2) break;
    }
    if (attempt < 2) await sleep(attempt === 0 ? 400 : 1200);
  }

  return { ok: false, error: lastError, runs };
}

export function parseTranscript(
  raw: string,
): { ok: true; value: Transcript } | { ok: false; error: string } {
  let value: unknown;
  try {
    value = JSON.parse(stripFence(raw));
  } catch {
    return { ok: false, error: "The model did not return JSON." };
  }
  if (!value || typeof value !== "object") {
    return { ok: false, error: "The model did not return a transcript." };
  }
  const record = value as Record<string, unknown>;
  const transcript =
    typeof record.transcript === "string" ? record.transcript.trim() : "";
  let confidence = typeof record.confidence === "number" ? record.confidence : Number.NaN;
  if (confidence > 1 && confidence <= 100) confidence = confidence / 100;
  if (!Number.isFinite(confidence)) confidence = transcript ? 0.5 : 0;
  confidence = Math.min(1, Math.max(0, confidence));
  const unreadable = record.unreadable === true || transcript.length === 0;
  return { ok: true, value: { transcript, confidence, unreadable } };
}

function stripFence(text: string): string {
  return text
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
}

function isRetryable(error: AiError): boolean {
  const message = `${error.message} ${error.run.error ?? ""}`.toLowerCase();
  if (message.includes("blocked")) return false;
  return /429|500|502|503|504|unavailable|rate limit|timeout|deadline|could not be reached|fetch failed|overloaded|high demand|resource[_ ]exhausted/.test(
    message,
  );
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
