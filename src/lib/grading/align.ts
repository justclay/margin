import type { GradeDraft } from "@/lib/grading/schema";
import { locateQuote } from "@/lib/review/highlight";
import { quoteFromOriginal, restoreStudentName, type VeilMap } from "@/lib/veil/name";

export function alignGrade(input: {
  original: string;
  veil: VeilMap;
  grade: GradeDraft;
  studentName: string;
  veiled: boolean;
}): GradeDraft {
  let dropped = false;
  const marks = input.grade.marks.map((mark) => {
    const evidence = mark.evidence
      .map((quote) => exactQuote(input.original, input.veil, quote, input.veiled))
      .filter((quote): quote is string => Boolean(quote));
    if (evidence.length < mark.evidence.length) dropped = true;
    const notes = mark.notes.map((note) => ({
      text: input.veiled ? restoreStudentName(note.text, input.studentName) : note.text,
      passage:
        exactQuote(input.original, input.veil, note.passage, input.veiled) ??
        evidence[0] ??
        "",
    }));
    return { ...mark, evidence, notes };
  });
  const reasons = [input.grade.secondLookReason];
  if (dropped) reasons.push("A quote could not be matched back to the essay.");
  return {
    ...input.grade,
    marks,
    overall: input.veiled
      ? restoreStudentName(input.grade.overall, input.studentName)
      : input.grade.overall,
    secondLook: input.grade.secondLook || dropped,
    secondLookReason: input.veiled
      ? restoreStudentName(
          [...new Set(reasons.map((reason) => reason.trim()).filter(Boolean))].join(" "),
          input.studentName,
        )
      : [...new Set(reasons.map((reason) => reason.trim()).filter(Boolean))].join(" "),
  };
}

function exactQuote(
  original: string,
  veil: VeilMap,
  quote: string,
  veiled: boolean,
): string | null {
  if (!quote.trim()) return null;
  if (!veiled) {
    const found = locateQuote(original, quote);
    return found ? original.slice(found.start, found.end) : null;
  }
  return quoteFromOriginal(original, veil, quote);
}
