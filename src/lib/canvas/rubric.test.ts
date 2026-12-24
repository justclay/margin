import { describe, expect, it } from "vitest";
import { convertCanvasRubric } from "@/lib/canvas/rubric";

describe("Canvas rubric conversion", () => {
  it("turns Canvas criteria and ratings into Margin lines", () => {
    const converted = convertCanvasRubric(
      {
        id: 88,
        title: "Later start time",
        data: [
          {
            id: "_c1",
            description: "Claim",
            long_description: "<p>The essay takes a clear position.</p>",
            points: 8,
            ratings: [
              {
                description: "Clear",
                long_description: "The position is easy to find.",
                points: 8,
              },
              { description: "Missing", points: 0 },
            ],
          },
          {
            id: 2,
            description: "Evidence",
            points: 12,
            ratings: [{ description: "Enough", points: 12 }],
          },
        ],
      },
      "Fallback",
    );
    expect(converted?.canvasRubricId).toBe("88");
    expect(converted?.name).toBe("Later start time");
    expect(converted?.criteria).toHaveLength(2);
    expect(converted?.criteria[0]?.name).toBe("Claim");
    expect(converted?.criteria[0]?.points).toBe(8);
    expect(converted?.criteria[0]?.canvasCriterionId).toBe("_c1");
    expect(converted?.criteria[0]?.levels[0]?.description).toBe(
      "The position is easy to find.",
    );
    expect(converted?.criteria[0]?.levels[0]?.label).toBe("Clear");
  });

  it("returns nothing when Canvas sent no usable lines", () => {
    expect(convertCanvasRubric({ title: "Empty", data: [] }, "Essay")).toBeNull();
    expect(convertCanvasRubric(null, "Essay")).toBeNull();
  });
});
