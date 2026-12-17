import { describe, expect, it } from "vitest";
import { resolveRubric } from "@/lib/rubric/priority";

describe("resolveRubric", () => {
  it("prefers Canvas, then the uploaded file, then the shelf", () => {
    expect(
      resolveRubric({
        canvasRubricId: "canvas",
        uploadedRubricId: "upload",
        shelfRubricId: "shelf",
      }),
    ).toEqual({ rubricId: "canvas", tier: "canvas" });
    expect(
      resolveRubric({
        canvasRubricId: null,
        uploadedRubricId: "upload",
        shelfRubricId: "shelf",
      }),
    ).toEqual({ rubricId: "upload", tier: "uploaded" });
    expect(
      resolveRubric({
        canvasRubricId: null,
        uploadedRubricId: null,
        shelfRubricId: "shelf",
      }),
    ).toEqual({
      rubricId: "shelf",
      tier: "shelf",
    });
    expect(
      resolveRubric({
        canvasRubricId: null,
        uploadedRubricId: null,
        shelfRubricId: null,
      }),
    ).toEqual({
      rubricId: null,
      tier: null,
    });
  });
});
