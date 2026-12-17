import { z } from "zod";
import { parseLevels } from "@/lib/rubric/levels";
import type { CriterionDraft, LevelDescription } from "@/lib/rubric/types";

const levelSchema = z.object({
  label: z.string().trim().max(80).default(""),
  points: z.number().min(0).max(1000),
  description: z.string().trim().max(4000).default(""),
});

const criterionSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(160),
  points: z.number().min(0).max(1000),
  weight: z.number().gt(0).max(100).nullable(),
  levels: z.array(levelSchema).max(12),
});

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function asNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim()) return Number(value);
  return Number.NaN;
}

function asLevels(value: unknown, points: number): LevelDescription[] {
  if (typeof value === "string") return parseLevels(value);
  if (!Array.isArray(value)) {
    return [{ label: "", points, description: "" }];
  }
  return value.map((level) => {
    if (typeof level === "string") {
      return { label: "", points, description: level };
    }
    if (!level || typeof level !== "object") {
      return { label: "", points, description: "" };
    }
    const record = level as Record<string, unknown>;
    return {
      label: typeof record.label === "string" ? record.label : "",
      points: asNumber(record.points ?? record.score ?? points),
      description:
        typeof record.description === "string"
          ? record.description
          : typeof record.text === "string"
            ? record.text
            : "",
    };
  });
}

export function coerceRubricJson(value: unknown): unknown {
  let record = value;
  if (
    record &&
    typeof record === "object" &&
    "rubric" in record &&
    !("criteria" in record)
  ) {
    record = (record as { rubric: unknown }).rubric;
  }
  if (!record || typeof record !== "object") return record;
  const source = record as Record<string, unknown>;
  const criteria = Array.isArray(source.criteria)
    ? source.criteria
    : Array.isArray(source.rows)
      ? source.rows
      : [];
  return {
    name:
      typeof source.name === "string"
        ? source.name
        : typeof source.title === "string"
          ? source.title
          : "",
    criteria: criteria.map((item) => {
      if (!item || typeof item !== "object") return item;
      const row = item as Record<string, unknown>;
      const points = asNumber(row.points ?? row.score ?? row.maxPoints);
      const description = typeof row.description === "string" ? row.description : "";
      const levels =
        row.levels ??
        row.levelDescriptions ??
        row.level_descriptions ??
        (description ? [{ label: "", points, description }] : []);
      return {
        name: row.name ?? row.title ?? row.criterion ?? "",
        points,
        levels: asLevels(levels, Number.isFinite(points) ? points : 0),
      };
    }),
  };
}

const parsedRubricSchema = z.object({
  name: z.string().trim().min(1).max(160),
  criteria: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(160),
        points: z.number().gt(0).max(1000),
        levels: z.array(levelSchema).min(1).max(8),
      }),
    )
    .min(1)
    .max(30),
});

export type ParsedRubric = {
  name: string;
  criteria: CriterionDraft[];
};

export function parseRubricModelJson(
  text: string,
): { ok: true; rubric: ParsedRubric } | { ok: false; error: string } {
  let raw: unknown;
  try {
    const trimmed = text
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "");
    raw = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: "The model did not return JSON." };
  }
  const parsed = parsedRubricSchema.safeParse(coerceRubricJson(raw));
  if (!parsed.success) {
    const detail = parsed.error.issues
      .slice(0, 6)
      .map((issue) => `${issue.path.join(".") || "rubric"}: ${issue.message}`)
      .join("; ");
    return { ok: false, error: detail || "The JSON did not fit the rubric shape." };
  }
  return {
    ok: true,
    rubric: {
      name: parsed.data.name,
      criteria: parsed.data.criteria.map((criterion) => ({
        name: criterion.name,
        points: round2(criterion.points),
        weight: null,
        levels: criterion.levels.map((level) => ({
          label: level.label,
          points: round2(level.points),
          description: level.description,
        })),
      })),
    },
  };
}

function blankRow(criterion: {
  name?: string;
  points?: number;
  levels?: LevelDescription[];
}): boolean {
  const name = criterion.name?.trim() ?? "";
  const levels = criterion.levels ?? [];
  return (
    !name && levels.every((level) => !level.label.trim() && !level.description.trim())
  );
}

export function validateRubricPayload(input: {
  name: string;
  criteria: CriterionDraft[];
}):
  { ok: true; name: string; criteria: CriterionDraft[] } | { ok: false; error: string } {
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Give the rubric a name." };
  if (name.length > 160) return { ok: false, error: "That name is too long." };

  const filled = input.criteria.filter((criterion) => !blankRow(criterion));
  if (filled.length === 0) return { ok: false, error: "Add at least one criterion." };
  if (filled.some((criterion) => !criterion.name.trim())) {
    return { ok: false, error: "Every criterion needs a name, or clear the empty row." };
  }

  const normalized = filled.map((criterion) => {
    let levels = criterion.levels.map((level) => ({
      label: level.label.trim(),
      points: round2(level.points),
      description: level.description.trim(),
    }));
    if (levels.length === 0) {
      levels = [{ label: "", points: round2(criterion.points), description: "" }];
    }
    if (levels.length === 1 && levels[0]?.points === 0) {
      levels[0] = { ...levels[0], points: round2(criterion.points) };
    }
    return {
      id: criterion.id,
      name: criterion.name.trim(),
      points: round2(criterion.points),
      weight: criterion.weight,
      levels,
    };
  });

  const parsed = z.array(criterionSchema).max(30).safeParse(normalized);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the criterion names and point values, then try again.",
    };
  }
  return { ok: true, name, criteria: parsed.data };
}

export function totalPoints(criteria: { points: number }[]): number {
  return round2(
    criteria.reduce(
      (sum, criterion) =>
        sum + (Number.isFinite(criterion.points) ? criterion.points : 0),
      0,
    ),
  );
}
