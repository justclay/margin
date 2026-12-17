export type RubricLinks = {
  canvasRubricId: string | null;
  uploadedRubricId: string | null;
  shelfRubricId: string | null;
};

export type RubricChoice = {
  rubricId: string | null;
  tier: "canvas" | "uploaded" | "shelf" | null;
};

// When grading starts, Canvas wins, then a file read for that assignment, then a shelf rubric.
export function resolveRubric(links: RubricLinks): RubricChoice {
  if (links.canvasRubricId) return { rubricId: links.canvasRubricId, tier: "canvas" };
  if (links.uploadedRubricId)
    return { rubricId: links.uploadedRubricId, tier: "uploaded" };
  if (links.shelfRubricId) return { rubricId: links.shelfRubricId, tier: "shelf" };
  return { rubricId: null, tier: null };
}
