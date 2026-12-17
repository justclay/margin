import { estimateCostUsd } from "@/lib/ai/cost";
import {
  AiError,
  type AiRequest,
  type AiResponse,
  type AiRunRecord,
} from "@/lib/ai/types";
import { geminiModel, geminiRates, geminiThinkingLevel } from "@/lib/env";
import { safeErrorMessage } from "@/lib/errors";

type GeminiPart = { text?: string; thought?: boolean };

type GeminiBody = {
  candidates?: { content?: { parts?: GeminiPart[] } }[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
  };
  error?: { message?: string };
  promptFeedback?: { blockReason?: string };
};

export class GeminiClient {
  constructor(
    private readonly options: {
      apiKey: string;
      model: string;
      thinkingLevel: string | null;
      inputPerMillion: number;
      outputPerMillion: number;
    },
  ) {}

  async generate(request: AiRequest): Promise<AiResponse> {
    const started = Date.now();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.options.model)}:generateContent`;
    const generationConfig: Record<string, unknown> = {
      temperature: 0.2,
      maxOutputTokens: 8192,
    };
    if (request.json) generationConfig.responseMimeType = "application/json";
    if (this.options.thinkingLevel) {
      generationConfig.thinkingConfig = { thinkingLevel: this.options.thinkingLevel };
    }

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
        failedRun(request.kind ?? "rubric_parse", this.options.model, started, error),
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
      inputPerMillion: this.options.inputPerMillion,
      outputPerMillion: this.options.outputPerMillion,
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
      throw new AiError(reason, {
        kind: request.kind ?? "rubric_parse",
        model: this.options.model,
        tokensIn,
        tokensOut,
        cost,
        durationMs,
        status: "error",
        error: safeErrorMessage(new Error(reason)),
      });
    }

    return {
      text,
      model: this.options.model,
      tokensIn,
      tokensOut,
      cost,
      durationMs,
    };
  }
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
  return new GeminiClient({
    apiKey,
    model,
    thinkingLevel: geminiThinkingLevel(),
    inputPerMillion: rates.inputPerMillion,
    outputPerMillion: rates.outputPerMillion,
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
