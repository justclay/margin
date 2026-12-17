import { describe, expect, it } from "vitest";
import { formatPageList, parsePagePlan } from "@/lib/handin/ranges";

describe("page ranges", () => {
  it("reads names and reports pages that were left out", () => {
    const parsed = parsePagePlan("1-2: Maya Lin\n3: Devon Brooks\n", 4);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.ranges.map((range) => range.name)).toEqual([
      "Maya Lin",
      "Devon Brooks",
    ]);
    expect(parsed.ranges.map((range) => range.label)).toEqual(["1-2", "3"]);
    expect(parsed.unassigned).toEqual([4]);
    expect(formatPageList(parsed.unassigned)).toBe("4");
  });

  it("rejects overlap, backwards ranges, and a missing name", () => {
    expect(parsePagePlan("1-3: Maya Lin\n2-4: Devon Brooks", 4).ok).toBe(false);
    expect(parsePagePlan("4-2: Maya Lin", 4).ok).toBe(false);
    expect(parsePagePlan("1-2:", 2).ok).toBe(false);
    expect(parsePagePlan("9: Maya Lin", 2).ok).toBe(false);
  });
});
