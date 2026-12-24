import { canvasText } from "@/lib/canvas/html";
import type { CriterionDraft, LevelDescription } from "@/lib/rubric/types";

export type CanvasRubricRating = {
  id?: string | number | null;
  description?: string | null;
  long_description?: string | null;
  longDescription?: string | null;
  points?: number | null;
};

export type CanvasRubricCriterion = {
  id?: string | number | null;
  description?: string | null;
  long_description?: string | null;
  longDescription?: string | null;
  points?: number | null;
  ratings?: CanvasRubricRating[] | null;
};

export type CanvasRubricInput = {
  id?: string | number | null;
  title?: string | null;
  name?: string | null;
  points_possible?: number | null;
  criteria?: CanvasRubricCriterion[] | null;
  data?: CanvasRubricCriterion[] | null;
};

export type ConvertedCanvasRubric = {
  canvasRubricId: string | null;
  name: string;
  criteria: (CriterionDraft & { canvasCriterionId: string | null })[];
};

export function convertCanvasRubric(
  input: CanvasRubricInput | null | undefined,
  fallbackName: string,
): ConvertedCanvasRubric | null {
  if (!input) return null;
  const rows = Array.isArray(input.criteria)
    ? input.criteria
    : Array.isArray(input.data)
      ? input.data
      : [];
  const criteria = rows
    .map((row, index) => convertCriterion(row, index))
    .filter((row): row is CriterionDraft & { canvasCriterionId: string | null } =>
      Boolean(row),
    );
  if (criteria.length === 0) return null;
  const name =
    canvasText(input.title) ||
    canvasText(input.name) ||
    fallbackName.trim() ||
    "Canvas rubric";
  return {
    canvasRubricId: input.id == null ? null : String(input.id),
    name: name.slice(0, 160),
    criteria,
  };
}

function convertCriterion(
  row: CanvasRubricCriterion,
  index: number,
): (CriterionDraft & { canvasCriterionId: string | null }) | null {
  const name =
    canvasText(row.description) ||
    canvasText(row.long_description) ||
    canvasText(row.longDescription) ||
    `Criterion ${index + 1}`;
  const points = Number(row.points ?? 0);
  if (!Number.isFinite(points) || points < 0) return null;
  const ratings = Array.isArray(row.ratings) ? row.ratings : [];
  const levels: LevelDescription[] =
    ratings.length > 0
      ? ratings.map((rating) => ({
          label: canvasText(rating.description).slice(0, 80),
          points: Number.isFinite(Number(rating.points)) ? Number(rating.points) : 0,
          description: canvasText(rating.long_description ?? rating.longDescription),
        }))
      : [{ label: "", points, description: canvasText(row.long_description) }];
  return {
    name: name.slice(0, 160),
    points,
    weight: null,
    levels,
    canvasCriterionId: row.id == null ? null : String(row.id),
  };
}
