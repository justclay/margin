import { AiError, type AiClient, type AiRunRecord } from "@/lib/ai/types";
import { toRun } from "@/lib/ai/gemini";
import {
  essayNeedsSecondLook,
  parseGradeResponse,
  type GradeCriterion,
  type GradeDraft,
} from "@/lib/grading/schema";
import { buildFirstPassRequest } from "@/lib/grading/prompt";
import { safeErrorMessage } from "@/lib/errors";

export type GradeOutcome =
  | { ok: true; grade: GradeDraft; runs: AiRunRecord[] }
  | { ok: false; error: string; runs: AiRunRecord[] };

export async function gradeEssay(input: {
  client: AiClient;
  essay: string;
  title: string;
  prompt: string | null;
  tone: string;
  length: string;
  standingVoice: string;
  criteria: GradeCriterion[];
  sleep?: (ms: number) => Promise<void>;
}): Promise<GradeOutcome> {
  const sleep =
    input.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const runs: AiRunRecord[] = [];
  let correction = "";
  let lastError = "First pass could not read this essay.";

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const request = buildFirstPassRequest({ ...input, correction });
      const response = await input.client.generate(request);
      const parsed = parseGradeResponse(response.text, input.criteria, input.essay);
      if (parsed.ok) {
        runs.push(toRun(response, null, "first_pass"));
        return { ok: true, grade: applySecondLook(parsed.grade, input.essay), runs };
      }
      runs.push(toRun(response, parsed.error, "first_pass"));
      lastError = parsed.error;
      correction = `The previous JSON did not fit.\n${parsed.error}\nQuotes must be copied exactly from the essay. Use only the criterion ids you were given.`;
    } catch (error) {
      const run =
        error instanceof AiError
          ? { ...error.run, kind: "first_pass" as const }
          : {
              kind: "first_pass",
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
      const retry = error instanceof AiError && isRetryable(error);
      if (!retry) break;
    }
    if (attempt < 2) await sleep(attempt === 0 ? 400 : 1200);
  }

  return { ok: false, error: lastError, runs };
}

export function isRetryable(error: AiError): boolean {
  const message = `${error.message} ${error.run.error ?? ""}`.toLowerCase();
  if (message.includes("blocked")) return false;
  return /429|500|502|503|504|unavailable|rate limit|timeout|deadline|could not be reached|fetch failed|overloaded|high demand|resource[_ ]exhausted/.test(
    message,
  );
}

function applySecondLook(grade: GradeDraft, essay: string): GradeDraft {
  const reasons = [grade.secondLookReason];
  let secondLook = grade.secondLook;
  const length = essayNeedsSecondLook(essay);
  if (length) {
    secondLook = true;
    reasons.push(length);
  }
  if (grade.confidence < 0.55) {
    secondLook = true;
    reasons.push("The reading was uncertain.");
  }
  return {
    ...grade,
    secondLook,
    secondLookReason: [
      ...new Set(reasons.map((reason) => reason.trim()).filter(Boolean)),
    ].join(" "),
  };
}
