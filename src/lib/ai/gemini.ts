import { estimateCostUsd } from "@/lib/ai/cost";
import {
  AiError,
  type AiRequest,
  type AiResponse,
  type AiRunRecord,
} from "@/lib/ai/types";
import {
  geminiFallbackModel,
  geminiFallbackRates,
  geminiModel,
  geminiRates,
  geminiThinkingLevel,
} from "@/lib/env";
import { safeErrorMessage } from "@/lib/errors";

const RETRY_DELAY_MS = 400;

type GeminiPart = { text?: string; thought?: boolean };

type GeminiBody = {
  candidates?: { content?: { parts?: GeminiPart[] } }[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
  };
  error?: { message?: string; status?: string };
  promptFeedback?: { blockReason?: string };
};

type ModelProfile = {
  model: string;
  thinkingLevel: string | null;
  inputPerMillion: number;
  outputPerMillion: number;
};

export type ThinkingConfig = { thinkingLevel: string } | { thinkingBudget: number };

export function thinkingConfigFor(
  model: string,
  level: string | null,
): ThinkingConfig | null {
  if (!level?.trim()) return null;
  const normalized = level.trim().toUpperCase();
  if (usesThinkingBudget(model)) return budgetFor(model, normalized);
  if (normalized === "MINIMAL" && rejectsMinimal(model)) return { thinkingLevel: "LOW" };
  return { thinkingLevel: normalized };
}

function usesThinkingBudget(model: string): boolean {
  return /gemini-2\.[05]/i.test(model);
}

function rejectsMinimal(model: string): boolean {
  return /gemini-4|gemini-3\.[78]|gemini-3\.1-pro/i.test(model);
}

function budgetFor(model: string, level: string): ThinkingConfig | null {
  const pro = /pro/i.test(model);
  if (level === "MINIMAL") return { thinkingBudget: pro ? 128 : 0 };
  const amounts: Record<string, number> = { LOW: 1024, MEDIUM: 8192, HIGH: 24576 };
  const amount = amounts[level];
  if (!amount) return null;
  if (pro) return { thinkingBudget: Math.max(128, amount) };
  if (/flash-lite/i.test(model)) return { thinkingBudget: Math.max(512, amount) };
  return { thinkingBudget: amount };
}

export class GeminiClient {
  constructor(
    private readonly options: ModelProfile & {
      apiKey: string;
      fallback?: ModelProfile | null;
      sleep?: (ms: number) => Promise<void>;
    },
  ) {}

  async generate(request: AiRequest): Promise<AiResponse> {
    const primary = profileOf(this.options);
    try {
      return await this.complete(primary, request);
    } catch (error) {
      const fallback = this.options.fallback;
      if (!fallback?.model || !isOverloaded(error)) throw error;
      await this.pause();
      try {
        return await this.complete(primary, request);
      } catch (retryError) {
        if (!isOverloaded(retryError)) throw retryError;
        try {
          const response = await this.complete(fallback, request);
          console.warn(
            `Gemini model ${primary.model} was unavailable. Used ${response.model}. Estimated cost ${response.cost}.`,
          );
          return response;
        } catch (fallbackError) {
          console.warn(
            `Gemini model ${primary.model} was unavailable, and fallback ${fallback.model} also failed.`,
          );
          if (isOverloaded(fallbackError)) {
            throw new AiError(
              "The reading service is busy right now. Try again in a little while.",
              {
                ...fallbackError.run,
                error: `Fallback ${fallback.model} failed after ${primary.model} was unavailable. ${fallbackError.run.error ?? fallbackError.message}`,
              },
              true,
            );
          }
          throw fallbackError;
        }
      }
    }
  }

  private async pause() {
    const sleep =
      this.options.sleep ??
      ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    await sleep(RETRY_DELAY_MS);
  }

  private async complete(profile: ModelProfile, request: AiRequest): Promise<AiResponse> {
    const thinking = thinkingConfigFor(profile.model, profile.thinkingLevel);
    try {
      return await this.once(profile, request, thinking);
    } catch (error) {
      if (!thinking || !isThinkingRejection(error)) throw error;
      return this.once(profile, request, null);
    }
  }

  private async once(
    profile: ModelProfile,
    request: AiRequest,
    thinking: ThinkingConfig | null,
  ): Promise<AiResponse> {
    const started = Date.now();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(profile.model)}:generateContent`;
    const generationConfig: Record<string, unknown> = {
      temperature: 0.2,
      maxOutputTokens: 8192,
    };
    if (request.json) generationConfig.responseMimeType = "application/json";
    if (thinking) generationConfig.thinkingConfig = thinking;

    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": this.options.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: request.system }] },
          contents: [
            {
              role: "user",
              parts: request.parts.map((part) =>
                part.type === "text"
                  ? { text: part.text }
                  : {
                      inlineData: {
                        mimeType: part.mimeType,
                        data: part.data.toString("base64"),
                      },
                    },
              ),
            },
          ],
          generationConfig,
        }),
        signal: AbortSignal.timeout(60_000),
      });
    } catch (error) {
      throw new AiError(
        "The reading service could not be reached.",
        failedRun(request.kind ?? "rubric_parse", profile.model, started, error),
        true,
      );
    }

    const durationMs = Date.now() - started;
    let body: GeminiBody = {};
    try {
      body = (await response.json()) as GeminiBody;
    } catch {
      body = {};
    }

    const tokensIn = body.usageMetadata?.promptTokenCount ?? 0;
    const tokensOut =
      (body.usageMetadata?.candidatesTokenCount ?? 0) +
      (body.usageMetadata?.thoughtsTokenCount ?? 0);
    const cost = estimateCostUsd(tokensIn, tokensOut, {
      inputPerMillion: profile.inputPerMillion,
      outputPerMillion: profile.outputPerMillion,
    });
    const text = (body.candidates?.[0]?.content?.parts ?? [])
      .filter((part) => part.text && !part.thought)
      .map((part) => part.text)
      .join("")
      .trim();

    if (!response.ok || body.error || body.promptFeedback?.blockReason || !text) {
      const reason =
        body.error?.message ||
        (body.promptFeedback?.blockReason
          ? `Blocked: ${body.promptFeedback.blockReason}`
          : "") ||
        `The reading service returned ${response.status}.`;
      throw new AiError(
        reason,
        {
          kind: request.kind ?? "rubric_parse",
          model: profile.model,
          tokensIn,
          tokensOut,
          cost,
          durationMs,
          status: "error",
          error: safeErrorMessage(new Error(reason)),
        },
        isDemandFailure(response.status, body, reason),
      );
    }

    return {
      text,
      model: profile.model,
      tokensIn,
      tokensOut,
      cost,
      durationMs,
    };
  }
}

function profileOf(options: ModelProfile): ModelProfile {
  return {
    model: options.model,
    thinkingLevel: options.thinkingLevel,
    inputPerMillion: options.inputPerMillion,
    outputPerMillion: options.outputPerMillion,
  };
}

function isOverloaded(error: unknown): error is AiError {
  return error instanceof AiError && error.overloaded;
}

function isThinkingRejection(error: unknown): boolean {
  if (!(error instanceof AiError) || error.overloaded) return false;
  return /thinking/i.test(`${error.message} ${error.run.error ?? ""}`);
}

function isDemandFailure(status: number, body: GeminiBody, reason: string): boolean {
  if (/blocked/i.test(reason)) return false;
  const blob = `${status} ${body.error?.status ?? ""} ${reason}`.toLowerCase();
  return /429|500|502|503|504|unavailable|resource_exhausted|resource exhausted|rate limit|overloaded|high demand/.test(
    blob,
  );
}

function failedRun(
  kind: string,
  model: string,
  started: number,
  error: unknown,
): AiRunRecord {
  return {
    kind,
    model,
    tokensIn: 0,
    tokensOut: 0,
    cost: 0,
    durationMs: Date.now() - started,
    status: "error",
    error: safeErrorMessage(error),
  };
}

export function geminiClient(model = geminiModel()): GeminiClient {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set.");
  }
  const rates = geminiRates();
  const thinkingLevel = geminiThinkingLevel();
  const fallbackName = geminiFallbackModel(model);
  const fallbackRates = fallbackName ? geminiFallbackRates(fallbackName) : null;
  return new GeminiClient({
    apiKey,
    model,
    thinkingLevel,
    inputPerMillion: rates.inputPerMillion,
    outputPerMillion: rates.outputPerMillion,
    fallback:
      fallbackName && fallbackRates
        ? {
            model: fallbackName,
            thinkingLevel,
            inputPerMillion: fallbackRates.inputPerMillion,
            outputPerMillion: fallbackRates.outputPerMillion,
          }
        : null,
  });
}

export function toRun(
  response: AiResponse,
  error: string | null,
  kind = "rubric_parse",
): AiRunRecord {
  return {
    kind,
    model: response.model,
    tokensIn: response.tokensIn,
    tokensOut: response.tokensOut,
    cost: response.cost,
    durationMs: response.durationMs,
    status: error ? "error" : "ok",
    error,
  };
}
