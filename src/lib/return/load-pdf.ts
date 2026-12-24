import { getReview } from "@/lib/stack/store";
import { pointBounds, sumFinalMarks } from "@/lib/marks/sum";
import { criterionCommentText } from "@/lib/return/comment";
import { buildFeedbackPdf } from "@/lib/return/pdf";

export async function feedbackPdfForEssay(input: {
  stackId: string;
  submissionId: string;
}): Promise<
  | { ok: true; bytes: Uint8Array; filename: string; studentName: string }
  | { ok: false; error: string; status: number }
> {
  const review = await getReview(input.stackId, input.submissionId);
  if (!review)
    return { ok: false, error: "That essay is not in this stack.", status: 404 };
  const signedOff =
    Boolean(review.essay.signedOffAt) || review.essay.status === "signed_off";
  if (!signedOff) {
    return {
      ok: false,
      error: "Sign off this essay before making a feedback PDF.",
      status: 409,
    };
  }
  const criteria =
    review.rubric?.criteria.flatMap((line) => {
      if (!line.id) return [];
      const mark = review.marks.find((row) => row.criterionId === line.id);
      const comments = criterionCommentText(
        line.id,
        review.notes.map((note) => ({
          criterionId: note.criterionId,
          text: note.text,
        })),
      );
      return [
        {
          name: line.name,
          points: mark?.finalMark ?? null,
          max: pointBounds(line).max,
          comments: comments ? comments.split(/\n\n/) : [],
        },
      ];
    }) ?? [];
  const total = sumFinalMarks(criteria.map((line) => ({ finalMark: line.points })));
  const possible = criteria.reduce((sum, line) => sum + line.max, 0);
  const pdf = await buildFeedbackPdf({
    studentName: review.essay.studentName,
    assignmentTitle: review.stackTitle,
    essayText: review.essay.essayText ?? "",
    overallNote: review.essay.overallNote,
    total,
    possible: possible || null,
    criteria,
    notes: review.notes.map((note) => ({
      passage: note.anchoredPassage,
      text: note.text,
    })),
  });
  return {
    ok: true,
    bytes: pdf.bytes,
    filename: pdf.filename,
    studentName: review.essay.studentName,
  };
}
