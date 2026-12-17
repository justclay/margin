import { describe, expect, it } from "vitest";
import { AiError, type AiClient, type AiResponse } from "@/lib/ai/types";
import { runLimited } from "@/lib/grading/batch";
import { gradeEssay } from "@/lib/grading/grade";
import { parseGradeResponse, type GradeCriterion } from "@/lib/grading/schema";
import { parseTranscript } from "@/lib/faircopy/transcribe";
import { highlightEssay } from "@/lib/review/highlight";
import { sumFinalMarks } from "@/lib/marks/sum";
import { deriveStackStatus } from "@/lib/stack/status";
import { readFileSync } from "node:fs";

const criteria: GradeCriterion[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Claim and evidence",
    points: 6,
    levels: [
      { label: "Strong", points: 6, description: "Specific." },
      { label: "Not yet", points: 1, description: "Unclear." },
    ],
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Organization",
    points: 4,
    levels: [
      { label: "Strong", points: 4, description: "Ordered." },
      { label: "Not yet", points: 1, description: "No shape." },
    ],
  },
];

const essay =
  "The quiet room is the point of the library. Students need a page they can answer for before the project begins.";

function response(text: string, cost = 0.01): AiResponse {
  return {
    text,
    model: "test-model",
    tokensIn: 100,
    tokensOut: 50,
    cost,
    durationMs: 12,
  };
}

function goodJson(points = { claim: 5, organization: 3 }) {
  return JSON.stringify({
    criteria: [
      {
        criterionId: criteria[0]?.id,
        points: points.claim,
        evidence: ["The quiet room is the point of the library."],
        notes: [
          {
            passage: "The quiet room is the point of the library.",
            text: "The claim is specific and stays with the room.",
          },
        ],
      },
      {
        criterionId: criteria[1]?.id,
        points: points.organization,
        evidence: ["Students need a page they can answer for before the project begins."],
        notes: [],
      },
    ],
    overall: "A clear line of thought.",
    confidence: 0.8,
    secondLook: false,
    secondLookReason: "",
  });
}

describe("structured grading", () => {
  it("accepts marks inside the rubric and rejects a quote that is not in the essay", () => {
    const parsed = parseGradeResponse(goodJson(), criteria, essay);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.grade.marks.map((mark) => mark.points)).toEqual([5, 3]);

    const bad = goodJson();
    const swapped = bad.replace(
      "The quiet room is the point of the library.",
      "This sentence was never written.",
    );
    const rejected = parseGradeResponse(swapped, criteria, essay);
    expect(rejected.ok).toBe(false);
  });

  it("rejects a mark outside the criterion range", () => {
    const rejected = parseGradeResponse(
      goodJson({ claim: 12, organization: 3 }),
      criteria,
      essay,
    );
    expect(rejected.ok).toBe(false);
  });

  it("retries invalid JSON and a rate limit, then keeps the successful cost", async () => {
    const sleeps: number[] = [];
    let calls = 0;
    const client: AiClient = {
      async generate() {
        calls += 1;
        if (calls === 1) return response("not json", 0.02);
        if (calls === 2) {
          throw new AiError("429 rate limit", {
            kind: "first_pass",
            model: "test-model",
            tokensIn: 10,
            tokensOut: 0,
            cost: 0.03,
            durationMs: 4,
            status: "error",
            error: "429 rate limit",
          });
        }
        return response(goodJson(), 0.04);
      },
    };
    const outcome = await gradeEssay({
      client,
      essay,
      title: "Quiet reading",
      prompt: null,
      tone: "kind",
      length: "brief",
      standingVoice: "",
      criteria,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    });
    expect(outcome.ok).toBe(true);
    expect(calls).toBe(3);
    expect(sleeps).toEqual([400, 1200]);
    if (!outcome.ok) return;
    expect(outcome.runs.map((run) => run.cost)).toEqual([0.02, 0.03, 0.04]);
    expect(outcome.grade.marks).toHaveLength(2);
  });

  it("flags the essay for a second look instead of throwing when every attempt fails", async () => {
    const client: AiClient = {
      async generate() {
        return response("{", 0.01);
      },
    };
    const outcome = await gradeEssay({
      client,
      essay,
      title: "Quiet reading",
      prompt: null,
      tone: "plain",
      length: "medium",
      standingVoice: "",
      criteria,
      sleep: async () => {},
    });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.runs).toHaveLength(3);
    expect(outcome.error).toMatch(/JSON/);
  });

  it("does not retry a blocked response", async () => {
    let calls = 0;
    const client: AiClient = {
      async generate() {
        calls += 1;
        throw new AiError("Blocked: SAFETY", {
          kind: "first_pass",
          model: "test-model",
          tokensIn: 0,
          tokensOut: 0,
          cost: 0,
          durationMs: 1,
          status: "error",
          error: "Blocked: SAFETY",
        });
      },
    };
    const outcome = await gradeEssay({
      client,
      essay,
      title: "Quiet reading",
      prompt: null,
      tone: "kind",
      length: "medium",
      standingVoice: "",
      criteria,
      sleep: async () => {
        throw new Error("should not sleep");
      },
    });
    expect(outcome.ok).toBe(false);
    expect(calls).toBe(1);
  });

  it("forces a second look on a very short essay", async () => {
    const short = "Quiet reading matters more.";
    const body = goodJson().replace(
      "The quiet room is the point of the library.",
      "Quiet reading matters more.",
    );
    const client: AiClient = {
      async generate() {
        return response(
          body.replace(
            "Students need a page they can answer for before the project begins.",
            "Quiet reading matters more.",
          ),
        );
      },
    };
    const outcome = await gradeEssay({
      client,
      essay: short,
      title: "Quiet reading",
      prompt: null,
      tone: "kind",
      length: "brief",
      standingVoice: "",
      criteria,
      sleep: async () => {},
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.grade.secondLook).toBe(true);
    expect(outcome.grade.secondLookReason).toMatch(/short/);
  });
});

describe("fair copy, marks, and the batch runner", () => {
  it("parses a transcript and refuses to treat a blank page as an essay", () => {
    const parsed = parseTranscript(
      '{"transcript":"The room is quiet [illegible] today.","confidence":0.7,"unreadable":false}',
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.transcript).toContain("[illegible]");
    const empty = parseTranscript('{"transcript":"","confidence":0.1,"unreadable":true}');
    expect(empty.ok).toBe(true);
    if (!empty.ok) return;
    expect(empty.value.unreadable).toBe(true);
  });

  it("sums final marks and leaves a missing mark out of the total", () => {
    expect(sumFinalMarks([{ finalMark: 5 }, { finalMark: 3 }, { finalMark: null }])).toBe(
      8,
    );
    expect(sumFinalMarks([{ finalMark: null }])).toBeNull();
  });

  it("highlights a quoted passage and keeps the ink readable", () => {
    const pieces = highlightEssay(essay, ["the point of the library"]);
    expect(pieces.some((piece) => piece.marked && piece.text.includes("library"))).toBe(
      true,
    );
    expect(pieces.map((piece) => piece.text).join("")).toBe(essay);
  });

  it("runs a limited number of essays at once and keeps going after one fails", async () => {
    let active = 0;
    let peak = 0;
    const results = await runLimited([1, 2, 3, 4, 5], 2, async (item) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 15));
      active -= 1;
      if (item === 3) return "failed";
      return "graded";
    });
    expect(peak).toBeLessThanOrEqual(2);
    expect(peak).toBe(2);
    expect(results).toEqual(["graded", "graded", "failed", "graded", "graded"]);
  });

  it("derives a stack status from the essays in it", () => {
    expect(deriveStackStatus([])).toBe("open");
    expect(deriveStackStatus(["ready", "unreadable"])).toBe("hand_in");
    expect(deriveStackStatus(["needs_fair_copy", "ready"])).toBe("fair_copy");
    expect(deriveStackStatus(["grading", "graded"])).toBe("first_pass");
    expect(deriveStackStatus(["graded", "signed_off"])).toBe("review");
    expect(deriveStackStatus(["signed_off", "signed_off"])).toBe("signed_off");
  });

  it("does not put sample essays in the production seed", () => {
    const seed = readFileSync(
      new URL("../../../scripts/seed.ts", import.meta.url),
      "utf8",
    );
    expect(seed).not.toContain("SAMPLE_ESSAYS");
    expect(seed).not.toContain("loadSampleStack");
  });
});
