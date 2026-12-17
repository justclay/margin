import { afterEach, describe, expect, it, vi } from "vitest";
import { GeminiClient } from "@/lib/ai/gemini";

afterEach(() => {
  vi.unstubAllGlobals();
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
