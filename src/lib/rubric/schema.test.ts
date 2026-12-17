import { describe, expect, it } from "vitest";
import {
  coerceRubricJson,
  parseRubricModelJson,
  totalPoints,
  validateRubricPayload,
} from "@/lib/rubric/schema";
import { STARTER_CRITERIA, STARTER_RUBRIC_NAME } from "@/lib/rubric/starter";

const sample = {
  name: "Period 3 argument",
  criteria: [
    {
      name: "Claim",
      points: "4",
      levels: [
        { label: "Strong", points: "4", description: "The claim is specific." },
        { label: "Not yet", points: 1, description: "The claim is missing." },
      ],
    },
  ],
};

describe("rubric schema", () => {
  it("reads fenced JSON and numeric strings", () => {
    const parsed = parseRubricModelJson("```json\n" + JSON.stringify(sample) + "\n```");
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.rubric.criteria[0]?.points).toBe(4);
    expect(parsed.rubric.criteria[0]?.levels[0]?.points).toBe(4);
  });

  it("unwraps a rubric envelope and rejects an empty list", () => {
    expect(coerceRubricJson({ rubric: sample })).toMatchObject({
      name: "Period 3 argument",
    });
    const parsed = parseRubricModelJson(JSON.stringify({ name: "Empty", criteria: [] }));
    expect(parsed.ok).toBe(false);
  });

  it("accepts the starter and totals its points", () => {
    const result = validateRubricPayload({
      name: STARTER_RUBRIC_NAME,
      criteria: STARTER_CRITERIA,
    });
    expect(result.ok).toBe(true);
    expect(totalPoints(STARTER_CRITERIA)).toBe(20);
  });

  it("asks for a name and drops a fully blank row", () => {
    expect(validateRubricPayload({ name: "  ", criteria: STARTER_CRITERIA }).ok).toBe(
      false,
    );
    const result = validateRubricPayload({
      name: "Notes",
      criteria: [
        ...STARTER_CRITERIA.slice(0, 1),
        {
          name: " ",
          points: 0,
          weight: null,
          levels: [{ label: "", points: 0, description: "" }],
        },
      ],
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.criteria).toHaveLength(1);
  });
});
