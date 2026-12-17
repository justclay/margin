import { describe, expect, it } from "vitest";
import { formatLevels, parseLevels } from "@/lib/rubric/levels";
import { STARTER_CRITERIA } from "@/lib/rubric/starter";

describe("level descriptions", () => {
  it("round-trips the starter lines", () => {
    for (const criterion of STARTER_CRITERIA) {
      expect(parseLevels(formatLevels(criterion.levels))).toEqual(criterion.levels);
    }
  });

  it("keeps a wrapped sentence with the level it continues", () => {
    const levels = parseLevels(
      "4 — Strong: The claim stays.\nIt answers a counterclaim.\n1 — Not yet: Missing.",
    );
    expect(levels).toEqual([
      {
        label: "Strong",
        points: 4,
        description: "The claim stays.\nIt answers a counterclaim.",
      },
      { label: "Not yet", points: 1, description: "Missing." },
    ]);
  });
});
