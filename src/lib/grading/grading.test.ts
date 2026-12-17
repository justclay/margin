import { describe, expect, it } from "vitest";
import { parseGradeJson } from "@/lib/grading/schema";
import {
  confidenceLabel,
  quoteInText,
  splitForHighlight,
  veilEssay,
} from "@/lib/grading/text";
import type { AiClient } from "@/lib/ai/types";
import { readEssay } from "@/lib/grading/read";

const guide = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Claim and evidence",
    points: 6,
    levels: [{ label: "Strong", points: 6, description: "The claim stays put." }],
  },
];

const essay = "The school should start later because first period is wasted on sleep.";

describe("grading text", () => {
  it("hides a student’s name when the veil is on", () => {
    const veiled = veilEssay(
      "Avery Cole argues that Avery is tired. Cole is not the only one.",
      "Avery Cole",
      true,
    );
    expect(veiled.toLowerCase()).not.toContain("avery");
    expect(veiled.toLowerCase()).not.toContain("cole");
    expect(veilEssay("Avery is tired.", "Avery Cole", false)).toContain("Avery");
  });

  it("keeps only quotes that actually appear in the essay", () => {
    expect(quoteInText(essay, "The school should start later")).toBe(true);
    expect(quoteInText(essay, "a brilliant thesis")).toBe(false);
    expect(quoteInText(essay, "later")).toBe(false);
  });

  it("highlights a passage even when the spaces differ", () => {
    const parts = splitForHighlight(
      "The school  should start later because first period is wasted.",
      ["The school should start later"],
    );
    expect(parts.some((part) => part.marked && part.text.includes("school"))).toBe(true);
  });

  it("labels confidence in plain words", () => {
    expect(confidenceLabel(0.9)).toBe("Steady");
    expect(confidenceLabel(0.6)).toBe("Fairly sure");
    expect(confidenceLabel(0.2)).toBe("Unsure");
  });
});

describe("parseGradeJson", () => {
  it("clamps the mark and drops a quote that is not in the essay", () => {
    const parsed = parseGradeJson(
      JSON.stringify({
        criteria: [
          {
            criterionId: guide[0]?.id,
            mark: "9",
            confidence: 1.4,
            evidence: ["The school should start later", "not in the essay at all"],
            note: "The claim is clear.",
          },
        ],
      }),
      guide,
      essay,
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.marks[0]?.mark).toBe(6);
    expect(parsed.marks[0]?.confidence).toBe(1);
    expect(parsed.marks[0]?.evidence).toEqual(["The school should start later"]);
  });
});

describe("readEssay", () => {
  it("retries once when the first JSON does not fit", async () => {
    let calls = 0;
    const ai: AiClient = {
      async generate() {
        calls += 1;
        if (calls === 1) {
          return {
            text: "nope",
            model: "test",
            tokensIn: 3,
            tokensOut: 1,
            cost: 0,
            durationMs: 1,
          };
        }
        return {
          text: JSON.stringify({
            criteria: [
              {
                criterionId: guide[0]?.id,
                mark: 4,
                confidence: 0.7,
                evidence: ["The school should start later"],
                note: "Name the because more clearly.",
              },
            ],
          }),
          model: "test",
          tokensIn: 8,
          tokensOut: 4,
          cost: 0.01,
          durationMs: 2,
        };
      },
    };
    const result = await readEssay(ai, {
      guide,
      essay,
      prompt: "Should school start later?",
      voice: "Sound like a teacher in the margin.",
    });
    expect(calls).toBe(2);
    expect(result.marks[0]?.mark).toBe(4);
    expect(result.runs[1]?.kind).toBe("essay_grade");
    expect(result.runs[1]?.error).toBeNull();
  });
});
