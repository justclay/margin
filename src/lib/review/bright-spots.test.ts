import { describe, expect, it } from "vitest";
import { selectBrightSpots } from "@/lib/review/bright-spots";

describe("bright spots selector", () => {
  it("picks strong quoted moments from high-scoring criteria", () => {
    const spots = selectBrightSpots([
      {
        essayId: "a",
        studentName: "Maya Lin",
        marks: [
          {
            criterionName: "Claim and evidence",
            finalMark: 6,
            max: 6,
            evidenceQuotes: [
              "A conversation can be useful after a reader has something to bring to it.",
            ],
          },
        ],
        notes: [
          {
            text: "The claim stays specific and clear.",
            anchoredPassage:
              "A conversation can be useful after a reader has something to bring to it.",
          },
        ],
      },
      {
        essayId: "b",
        studentName: "Devon Brooks",
        marks: [
          {
            criterionName: "Claim and evidence",
            finalMark: 4,
            max: 6,
            evidenceQuotes: [
              "Give the class twelve minutes with a chapter and one question they have to answer in writing.",
            ],
          },
        ],
        notes: [],
      },
      {
        essayId: "c",
        studentName: "Priya Shah",
        marks: [
          {
            criterionName: "Claim and evidence",
            finalMark: 1,
            max: 6,
            evidenceQuotes: ["Reading is calmer."],
          },
        ],
        notes: [],
      },
    ]);
    expect(spots.length).toBeGreaterThanOrEqual(2);
    expect(spots[0]?.studentName).toBe("Maya Lin");
    expect(spots.some((spot) => spot.studentName === "Priya Shah")).toBe(false);
    expect(spots[0]?.quote).toContain("conversation can be useful");
  });
});
