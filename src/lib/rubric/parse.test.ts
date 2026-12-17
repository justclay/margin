import { describe, expect, it } from "vitest";
import type { AiClient, AiRequest, AiResponse } from "@/lib/ai/types";
import { interpretRubric } from "@/lib/rubric/parse";

const valid = {
  name: "Class rubric",
  criteria: [
    {
      name: "Claim",
      points: 4,
      levels: [{ label: "Strong", points: 4, description: "The claim is specific." }],
    },
  ],
};

function response(text: string): AiResponse {
  return {
    text,
    model: "test-model",
    tokensIn: 12,
    tokensOut: 20,
    cost: 0.001,
    durationMs: 8,
  };
}

describe("interpretRubric", () => {
  it("retries once when the first JSON does not fit", async () => {
    const requests: AiRequest[] = [];
    const ai: AiClient = {
      async generate(request) {
        requests.push(request);
        if (requests.length === 1) return response("not json");
        return response(JSON.stringify(valid));
      },
    };
    const result = await interpretRubric(
      ai,
      { kind: "text", text: "Claim: 4 points", filename: "rubric.txt" },
      "Class rubric",
    );
    expect(requests).toHaveLength(2);
    expect(
      requests[1]?.parts[0]?.type === "text" &&
        requests[1].parts[0].text.includes("The previous JSON did not fit."),
    ).toBe(true);
    expect(result.rubric.name).toBe("Class rubric");
    expect(result.runs).toHaveLength(2);
    expect(result.runs[0]?.error).toBeTruthy();
    expect(result.runs[1]?.error).toBeNull();
  });

  it("stops after a second invalid reading", async () => {
    const ai: AiClient = {
      async generate() {
        return response("{");
      },
    };
    await expect(
      interpretRubric(ai, { kind: "text", text: "Claim", filename: "rubric.txt" }),
    ).rejects.toThrow(/couldn’t turn that file/i);
  });
});
