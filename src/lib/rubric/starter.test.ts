import { describe, expect, it } from "vitest";
import { STARTER_CRITERIA, STARTER_RUBRIC_NAME } from "@/lib/rubric/starter";
import { totalPoints } from "@/lib/rubric/schema";

describe("starter rubric", () => {
  it("covers the five writing lines in Margin’s own words", () => {
    expect(STARTER_RUBRIC_NAME).toBe("Utah grades 11–12 writing");
    expect(STARTER_CRITERIA.map((criterion) => criterion.name)).toEqual([
      "Claim and evidence",
      "Organization",
      "Development and analysis",
      "Style and word choice",
      "Conventions",
    ]);
    expect(totalPoints(STARTER_CRITERIA)).toBe(20);
    expect(JSON.stringify(STARTER_CRITERIA).toLowerCase()).not.toContain("cograder");
    for (const criterion of STARTER_CRITERIA) {
      expect(criterion.levels.length).toBeGreaterThanOrEqual(4);
      expect(Math.max(...criterion.levels.map((level) => level.points))).toBe(
        criterion.points,
      );
    }
  });
});
