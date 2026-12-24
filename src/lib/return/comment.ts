import { stripCanvasComment } from "@/lib/return/branding";

export type CriterionNote = {
  criterionId: string | null;
  text: string;
};

export function overallCommentText(input: {
  overallNote: string | null;
  notes: CriterionNote[];
}): string {
  const parts: string[] = [];
  const overall = stripCanvasComment(input.overallNote ?? "");
  if (overall) parts.push(overall);
  const wholeEssay = input.notes
    .filter((note) => !note.criterionId)
    .map((note) => stripCanvasComment(note.text))
    .filter(Boolean);
  parts.push(...wholeEssay);
  return parts.join("\n\n").trim();
}

export function criterionCommentText(
  criterionId: string,
  notes: CriterionNote[],
): string {
  return notes
    .filter((note) => note.criterionId === criterionId)
    .map((note) => stripCanvasComment(note.text))
    .filter(Boolean)
    .join("\n\n");
}
