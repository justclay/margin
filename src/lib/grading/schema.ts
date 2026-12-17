import { z } from "zod";
import { locateQuote } from "@/lib/review/highlight";
import { pointBounds, roundPoints } from "@/lib/marks/sum";
import type { LevelDescription } from "@/lib/rubric/types";

export type GradeCriterion = {
  id: string;
  name: string;
  points: number;
  levels: LevelDescription[];
};

export type GradeNote = { passage: string; text: string };

export type GradeMark = {
  criterionId: string;
  points: number;
  evidence: string[];
  notes: GradeNote[];
};

export type GradeDraft = {
  marks: GradeMark[];
  overall: string;
  confidence: number;
  secondLook: boolean;
  secondLookReason: string;
};

const noteSchema = z.object({
  passage: z.string().default(""),
  text: z.string().default(""),
});

const markSchema = z.object({
  criterionId: z.string(),
  points: z.number(),
  evidence: z.array(z.string()).default([]),
  notes: z.array(noteSchema).default([]),
});

const gradeSchema = z.object({
  criteria: z.array(markSchema),
  overall: z.string().default(""),
  confidence: z.number(),
  secondLook: z.boolean().default(false),
  secondLookReason: z.string().default(""),
});

export function parseGradeResponse(
  raw: string,
  criteria: GradeCriterion[],
  essay: string,
): { ok: true; grade: GradeDraft } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripFence(raw));
  } catch {
    return { ok: false, error: "The model did not return JSON." };
  }
  const coerced = coerceGrade(parsed);
  const result = gradeSchema.safeParse(coerced);
  if (!result.success) {
    return { ok: false, error: "The model JSON did not match the rubric." };
  }

  const expected = new Map(criteria.map((criterion) => [criterion.id, criterion]));
  const seen = new Set<string>();
  const marks: GradeMark[] = [];
  const problems: string[] = [];
  const words = wordCount(essay);

  for (const row of result.data.criteria) {
    const criterion = expected.get(row.criterionId);
    if (!criterion) {
      problems.push(`Unknown criterion ${row.criterionId}.`);
      continue;
    }
    if (seen.has(row.criterionId)) {
      problems.push(`Criterion ${criterion.name} was scored twice.`);
      continue;
    }
    seen.add(row.criterionId);
    const bounds = pointBounds(criterion);
    const points = roundPoints(row.points);
    if (points < bounds.min - 0.001 || points > bounds.max + 0.001) {
      problems.push(`${criterion.name} must be between ${bounds.min} and ${bounds.max}.`);
      continue;
    }
    const evidence = row.evidence
      .map((quote) => quote.trim())
      .filter(Boolean)
      .slice(0, 6);
    const missing = evidence.filter((quote) => !locateQuote(essay, quote));
    if (missing.length > 0) {
      problems.push(
        `A quote under ${criterion.name} is not copied from the essay: “${missing[0]?.slice(0, 80)}”.`,
      );
      continue;
    }
    if (words >= 40 && evidence.length === 0 && points > bounds.min) {
      problems.push(`${criterion.name} needs a quote copied from the essay.`);
      continue;
    }
    const notes = row.notes
      .map((note) => ({ passage: note.passage.trim(), text: note.text.trim() }))
      .filter((note) => note.text)
      .slice(0, 4)
      .map((note) => ({
        passage:
          note.passage && locateQuote(essay, note.passage)
            ? note.passage
            : (evidence[0] ?? ""),
        text: note.text.slice(0, 2000),
      }));
    marks.push({ criterionId: criterion.id, points, evidence, notes });
  }

  for (const criterion of criteria) {
    if (!seen.has(criterion.id)) problems.push(`Missing a mark for ${criterion.name}.`);
  }
  if (problems.length > 0) return { ok: false, error: problems.slice(0, 4).join(" ") };

  let confidence = result.data.confidence;
  if (confidence > 1 && confidence <= 100) confidence = confidence / 100;
  confidence = Math.min(1, Math.max(0, confidence));
  return {
    ok: true,
    grade: {
      marks,
      overall: result.data.overall.trim().slice(0, 4000),
      confidence,
      secondLook: result.data.secondLook,
      secondLookReason: result.data.secondLookReason.trim().slice(0, 500),
    },
  };
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function essayNeedsSecondLook(text: string): string | null {
  const words = wordCount(text);
  if (words < 40) return "The essay is very short.";
  if (words > 2500) return "The essay is unusually long.";
  return null;
}

function coerceGrade(value: unknown): unknown {
  let record = value;
  if (
    record &&
    typeof record === "object" &&
    "grade" in record &&
    !("criteria" in record)
  ) {
    record = (record as { grade: unknown }).grade;
  }
  if (!record || typeof record !== "object") return record;
  const source = record as Record<string, unknown>;
  const rows = Array.isArray(source.criteria)
    ? source.criteria
    : Array.isArray(source.marks)
      ? source.marks
      : [];
  return {
    criteria: rows.map((row) => {
      if (!row || typeof row !== "object") return row;
      const item = row as Record<string, unknown>;
      const notes = Array.isArray(item.notes)
        ? item.notes
        : Array.isArray(item.marginNotes)
          ? item.marginNotes
          : [];
      return {
        criterionId: item.criterionId ?? item.id ?? "",
        points: asNumber(item.points ?? item.mark ?? item.score),
        evidence: asStrings(item.evidence ?? item.quotes ?? item.evidenceQuotes),
        notes: notes.map((note) => {
          if (typeof note === "string") return { passage: "", text: note };
          if (!note || typeof note !== "object") return { passage: "", text: "" };
          const body = note as Record<string, unknown>;
          return {
            passage: typeof body.passage === "string" ? body.passage : "",
            text:
              typeof body.text === "string"
                ? body.text
                : typeof body.note === "string"
                  ? body.note
                  : "",
          };
        }),
      };
    }),
    overall:
      typeof source.overall === "string"
        ? source.overall
        : typeof source.overallNote === "string"
          ? source.overallNote
          : "",
    confidence: asNumber(source.confidence),
    secondLook: source.secondLook === true || source.second_look === true,
    secondLookReason:
      typeof source.secondLookReason === "string"
        ? source.secondLookReason
        : typeof source.reason === "string"
          ? source.reason
          : "",
  };
}

function asNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim()) return Number(value);
  return Number.NaN;
}

function asStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function stripFence(text: string): string {
  return text
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
}
