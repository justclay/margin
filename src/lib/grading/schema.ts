import { z } from "zod";
import { quoteInText } from "@/lib/grading/text";

export type CriterionGuide = {
  id: string;
  name: string;
  points: number;
  levels: { label: string; points: number; description: string }[];
};

export type CriterionMark = {
  criterionId: string;
  mark: number;
  confidence: number;
  evidence: string[];
  note: string;
};

const rawSchema = z.object({
  criteria: z
    .array(
      z.object({
        criterionId: z.string(),
        mark: z.coerce.number(),
        confidence: z.coerce.number().optional(),
        evidence: z.array(z.string()).optional(),
        note: z.string().optional(),
      }),
    )
    .optional(),
});

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function parseGradeJson(
  text: string,
  guide: CriterionGuide[],
  essay: string,
): { ok: true; marks: CriterionMark[] } | { ok: false; error: string } {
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
  const parsed = rawSchema.safeParse(raw);
  if (!parsed.success || !parsed.data.criteria?.length) {
    return { ok: false, error: "The JSON did not include criterion marks." };
  }
  const byId = new Map(guide.map((line) => [line.id, line]));
  const marks: CriterionMark[] = [];
  const seen = new Set<string>();
  for (const row of parsed.data.criteria) {
    const line = byId.get(row.criterionId);
    if (!line || seen.has(line.id)) continue;
    if (!Number.isFinite(row.mark)) continue;
    seen.add(line.id);
    const mark = round2(Math.min(line.points, Math.max(0, row.mark)));
    const confidence = round2(Math.min(1, Math.max(0, row.confidence ?? 0.5)));
    const evidence = (row.evidence ?? [])
      .map((quote) => quote.trim())
      .filter((quote) => quoteInText(essay, quote))
      .slice(0, 3);
    marks.push({
      criterionId: line.id,
      mark,
      confidence,
      evidence,
      note: (row.note ?? "").trim().slice(0, 800),
    });
  }
  if (marks.length === 0) {
    return { ok: false, error: "None of the marks matched this rubric." };
  }
  return { ok: true, marks };
}
