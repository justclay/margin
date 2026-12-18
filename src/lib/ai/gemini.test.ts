import { afterEach, describe, expect, it, vi } from "vitest";
import { AiError } from "@/lib/ai/types";
import { GeminiClient, geminiClient, thinkingConfigFor, toRun } from "@/lib/ai/gemini";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GeminiClient", () => {
  it("sends the key in a header and prices thinking tokens as output", async () => {
    const seen: { url: string; key: string; body: string }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        const headers = init.headers as Record<string, string>;
        seen.push({
          url: String(url),
          key: headers["x-goog-api-key"] ?? "",
          body: String(init.body),
        });
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [{ thought: true, text: "thinking" }, { text: '{"ok":true}' }],
                },
              },
            ],
            usageMetadata: {
              promptTokenCount: 1000,
              candidatesTokenCount: 1000,
              thoughtsTokenCount: 1000,
            },
          }),
        );
      }),
    );

    const client = new GeminiClient({
      apiKey: "test-key-should-not-leak",
      model: "gemini-3.5-flash-lite",
      thinkingLevel: "MINIMAL",
      inputPerMillion: 0.3,
      outputPerMillion: 2.5,
    });
    const result = await client.generate({
      system: "Return JSON",
      json: true,
      parts: [{ type: "text", text: "Read this rubric" }],
    });

    expect(seen[0]?.url).toContain("gemini-3.5-flash-lite:generateContent");
    expect(seen[0]?.url).not.toContain("test-key-should-not-leak");
    expect(seen[0]?.key).toBe("test-key-should-not-leak");
    expect(seen[0]?.body).toContain("MINIMAL");
    expect(result.text).toBe('{"ok":true}');
    expect(result.tokensOut).toBe(2000);
    expect(result.cost).toBeCloseTo(0.0053, 6);
  });
});

const PRIMARY = "gemini-3.5-flash-lite";
const FALLBACK = "gemini-3.1-flash-lite";

function answer(text = '{"ok":true}') {
  return {
    candidates: [{ content: { parts: [{ text }] } }],
    usageMetadata: {
      promptTokenCount: 1_000_000,
      candidatesTokenCount: 1_000_000,
      thoughtsTokenCount: 0,
    },
  };
}

function demand(status: number, message: string, code: string) {
  return {
    status,
    body: { error: { message, status: code } },
  };
}

function stubFetch(steps: Array<{ status?: number; body: unknown } | "throw">) {
  const seen: { url: string; body: string }[] = [];
  let n = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      seen.push({ url: String(url), body: String(init.body) });
      const step = steps[n];
      n += 1;
      if (!step || step === "throw") throw new Error("fetch failed");
      return new Response(JSON.stringify(step.body), { status: step.status ?? 200 });
    }),
  );
  return seen;
}

function client(options?: {
  fallback?: string | null;
  thinkingLevel?: string | null;
  sleep?: (ms: number) => Promise<void>;
}) {
  const sleeps: number[] = [];
  return {
    sleeps,
    client: new GeminiClient({
      apiKey: "test-key",
      model: PRIMARY,
      thinkingLevel:
        options?.thinkingLevel === undefined ? "MINIMAL" : options.thinkingLevel,
      inputPerMillion: 0.3,
      outputPerMillion: 2.5,
      fallback:
        options?.fallback === null
          ? null
          : {
              model: options?.fallback ?? FALLBACK,
              thinkingLevel:
                options?.thinkingLevel === undefined ? "MINIMAL" : options.thinkingLevel,
              inputPerMillion: 0.25,
              outputPerMillion: 1.5,
            },
      sleep:
        options?.sleep ??
        (async (ms) => {
          sleeps.push(ms);
        }),
    }),
  };
}

const request = {
  system: "Return JSON",
  json: true,
  kind: "first_pass",
  parts: [{ type: "text" as const, text: "Read this essay" }],
};

describe("Gemini fallback", () => {
  it("does not call the fallback when the primary model answers", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const seen = stubFetch([{ body: answer() }]);
    const { client: ai, sleeps } = client();
    const result = await ai.generate(request);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.url).toContain(`${PRIMARY}:generateContent`);
    expect(result.model).toBe(PRIMARY);
    expect(result.cost).toBeCloseTo(2.8, 6);
    expect(sleeps).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
    expect(toRun(result, null, "first_pass").model).toBe(PRIMARY);
  });

  it("retries a high-demand 503 once, then records the fallback model and its cost", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const seen = stubFetch([
      demand(
        503,
        "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
        "UNAVAILABLE",
      ),
      demand(
        429,
        "Resource has been exhausted (e.g. check quota).",
        "RESOURCE_EXHAUSTED",
      ),
      { body: answer('{"grade":true}') },
    ]);
    const { client: ai, sleeps } = client();
    const result = await ai.generate(request);

    expect(seen.map((call) => call.url)).toEqual([
      expect.stringContaining(`${PRIMARY}:generateContent`),
      expect.stringContaining(`${PRIMARY}:generateContent`),
      expect.stringContaining(`${FALLBACK}:generateContent`),
    ]);
    expect(sleeps).toEqual([400]);
    expect(result.model).toBe(FALLBACK);
    expect(result.text).toBe('{"grade":true}');
    expect(result.cost).toBeCloseTo(1.75, 6);
    expect(toRun(result, null, "first_pass")).toMatchObject({
      model: FALLBACK,
      cost: result.cost,
      status: "ok",
      kind: "first_pass",
    });
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(
        `Gemini model ${PRIMARY} was unavailable. Used ${FALLBACK}. Estimated cost ${result.cost}.`,
      ),
    );
  });

  it("returns the primary model when the retry succeeds", async () => {
    const seen = stubFetch([
      demand(503, "The model is overloaded. Please try again later.", "UNAVAILABLE"),
      { body: answer() },
    ]);
    const { client: ai, sleeps } = client();
    const result = await ai.generate(request);
    expect(seen).toHaveLength(2);
    expect(seen.every((call) => call.url.includes(PRIMARY))).toBe(true);
    expect(result.model).toBe(PRIMARY);
    expect(result.cost).toBeCloseTo(2.8, 6);
    expect(sleeps).toEqual([400]);
  });

  it("does not switch models when the fallback is disabled", async () => {
    const seen = stubFetch([
      demand(
        503,
        "This model is currently experiencing high demand. Please try again later.",
        "UNAVAILABLE",
      ),
      { body: answer() },
    ]);
    const { client: ai, sleeps } = client({ fallback: null });
    await expect(ai.generate(request)).rejects.toThrow(/high demand/);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.url).toContain(PRIMARY);
    expect(sleeps).toEqual([]);
  });

  it("says the service is busy when the fallback also fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const failedFallback = {
      status: 503,
      body: {
        error: {
          message: "This model is currently experiencing high demand.",
          status: "UNAVAILABLE",
        },
        usageMetadata: { promptTokenCount: 1_000_000, candidatesTokenCount: 1_000_000 },
      },
    };
    const seen = stubFetch([
      demand(503, "This model is currently experiencing high demand.", "UNAVAILABLE"),
      demand(503, "This model is currently experiencing high demand.", "UNAVAILABLE"),
      failedFallback,
    ]);
    const { client: ai } = client();
    const error = await ai.generate(request).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AiError);
    if (!(error instanceof AiError)) return;
    expect(error.message).toBe(
      "The reading service is busy right now. Try again in a little while.",
    );
    expect(error.run.model).toBe(FALLBACK);
    expect(error.run.status).toBe("error");
    expect(error.run.cost).toBeCloseTo(1.75, 6);
    expect(error.run.error).toContain(FALLBACK);
    expect(error.run.error).toContain(PRIMARY);
    expect(error.run.error).toMatch(/high demand/i);
    expect(seen).toHaveLength(3);
    expect(seen[2]?.url).toContain(FALLBACK);
    expect(warn).toHaveBeenCalled();
  });

  it("does not fall back after a blocked response", async () => {
    const seen = stubFetch([
      {
        status: 200,
        body: { promptFeedback: { blockReason: "SAFETY" } },
      },
      { body: answer() },
    ]);
    const { client: ai, sleeps } = client();
    await expect(ai.generate(request)).rejects.toThrow(/Blocked: SAFETY/);
    expect(seen).toHaveLength(1);
    expect(sleeps).toEqual([]);
  });

  it("sends a thinking budget to Gemini 2.5 and drops thinking config if that model rejects it", async () => {
    const seen = stubFetch([
      demand(503, "This model is currently experiencing high demand.", "UNAVAILABLE"),
      demand(503, "This model is currently experiencing high demand.", "UNAVAILABLE"),
      {
        status: 400,
        body: {
          error: {
            message: "thinkingBudget is not supported for this model.",
            status: "INVALID_ARGUMENT",
          },
        },
      },
      { body: answer() },
    ]);
    const { client: ai } = client({ fallback: "gemini-2.5-flash" });
    const result = await ai.generate(request);
    expect(result.model).toBe("gemini-2.5-flash");
    const fallbackBodies = seen.slice(2).map((call) => call.body);
    expect(fallbackBodies[0]).toContain('"thinkingBudget":0');
    expect(fallbackBodies[0]).not.toContain("thinkingLevel");
    expect(fallbackBodies[1]).not.toContain("thinkingConfig");
    expect(result.cost).toBeCloseTo(1.75, 6);
  });

  it("retries a Gemini 3 fallback without thinking config when MINIMAL is rejected", async () => {
    const seen = stubFetch([
      demand(503, "unavailable", "UNAVAILABLE"),
      demand(503, "unavailable", "UNAVAILABLE"),
      {
        status: 400,
        body: {
          error: {
            message: "thinkingLevel MINIMAL is not supported for this model.",
            status: "INVALID_ARGUMENT",
          },
        },
      },
      { body: answer() },
    ]);
    const { client: ai } = client();
    const result = await ai.generate(request);
    expect(result.model).toBe(FALLBACK);
    expect(seen[2]?.body).toContain('"thinkingLevel":"MINIMAL"');
    expect(seen[3]?.body).not.toContain("thinkingConfig");
  });
});

describe("thinkingConfigFor", () => {
  it("keeps MINIMAL on flash-lite and adapts models that reject it", () => {
    expect(thinkingConfigFor("gemini-3.5-flash-lite", "MINIMAL")).toEqual({
      thinkingLevel: "MINIMAL",
    });
    expect(thinkingConfigFor("gemini-3.1-flash-lite", "minimal")).toEqual({
      thinkingLevel: "MINIMAL",
    });
    expect(thinkingConfigFor("gemini-3.8-flash", "MINIMAL")).toEqual({
      thinkingLevel: "LOW",
    });
    expect(thinkingConfigFor("gemini-4-hydrogen", "MINIMAL")).toEqual({
      thinkingLevel: "LOW",
    });
    expect(thinkingConfigFor("gemini-2.5-flash", "MINIMAL")).toEqual({
      thinkingBudget: 0,
    });
    expect(thinkingConfigFor("gemini-2.5-pro", "MINIMAL")).toEqual({
      thinkingBudget: 128,
    });
    expect(thinkingConfigFor("gemini-2.5-flash-lite", "LOW")).toEqual({
      thinkingBudget: 1024,
    });
    expect(thinkingConfigFor("gemini-3.5-flash-lite", null)).toBeNull();
  });
});

describe("geminiClient fallback wiring", () => {
  const keys = [
    "GEMINI_API_KEY",
    "GEMINI_MODEL",
    "GEMINI_FALLBACK_MODEL",
    "GEMINI_FALLBACK_INPUT_USD_PER_MILLION",
    "GEMINI_FALLBACK_OUTPUT_USD_PER_MILLION",
    "GEMINI_THINKING_LEVEL",
  ] as const;
  const previous = new Map<string, string | undefined>();

  afterEach(() => {
    for (const key of keys) {
      const value = previous.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    previous.clear();
  });

  function remember() {
    for (const key of keys) previous.set(key, process.env[key]);
  }

  it("uses the configured fallback and its prices when the primary is overloaded", async () => {
    remember();
    process.env.GEMINI_API_KEY = "test-key";
    process.env.GEMINI_MODEL = PRIMARY;
    process.env.GEMINI_FALLBACK_MODEL = "gemini-2.5-flash-lite";
    process.env.GEMINI_FALLBACK_INPUT_USD_PER_MILLION = "0.10";
    process.env.GEMINI_FALLBACK_OUTPUT_USD_PER_MILLION = "0.40";
    process.env.GEMINI_THINKING_LEVEL = "MINIMAL";
    const seen = stubFetch([
      demand(503, "This model is currently experiencing high demand.", "UNAVAILABLE"),
      demand(503, "This model is currently experiencing high demand.", "UNAVAILABLE"),
      { body: answer() },
    ]);
    const result = await geminiClient().generate(request);
    expect(seen[2]?.url).toContain("gemini-2.5-flash-lite:generateContent");
    expect(seen[2]?.body).toContain('"thinkingBudget":0');
    expect(seen[2]?.body).not.toContain("thinkingLevel");
    expect(result.model).toBe("gemini-2.5-flash-lite");
    expect(result.cost).toBeCloseTo(0.5, 6);
  });

  it("skips the fallback when it is off or the same as the primary model", async () => {
    remember();
    process.env.GEMINI_API_KEY = "test-key";
    process.env.GEMINI_MODEL = PRIMARY;
    process.env.GEMINI_FALLBACK_MODEL = "off";
    const seen = stubFetch([
      demand(503, "This model is currently experiencing high demand.", "UNAVAILABLE"),
    ]);
    await expect(geminiClient().generate(request)).rejects.toThrow(/high demand/);
    expect(seen).toHaveLength(1);

    process.env.GEMINI_FALLBACK_MODEL = PRIMARY;
    stubFetch([
      demand(503, "This model is currently experiencing high demand.", "UNAVAILABLE"),
    ]);
    await expect(geminiClient(PRIMARY).generate(request)).rejects.toThrow(/high demand/);
  });
});
