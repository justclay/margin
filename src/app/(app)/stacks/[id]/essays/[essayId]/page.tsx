import { notFound } from "next/navigation";
import { z } from "zod";
import { ReviewDesk } from "@/components/review-desk";
import { formatCost } from "@/lib/format";
import { geminiConfigured } from "@/lib/env";
import { pointBounds } from "@/lib/marks/sum";
import { cookies } from "next/headers";
import { parseTheme, THEME_COOKIE } from "@/lib/auth/constants";
import { requireUser } from "@/lib/auth/current-user";
import { getReviewDesk } from "@/lib/review/desk";

export const metadata = { title: "Review" };

export default async function ReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; essayId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id, essayId } = await params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(essayId).success) {
    notFound();
  }
  const desk = await getReviewDesk(id, essayId);
  if (!desk) notFound();
  const user = await requireUser();
  const jar = await cookies();
  const theme = user.theme ?? parseTheme(jar.get(THEME_COOKIE)?.value) ?? "day";
  const query = await searchParams;
  const essay = desk.review.essay;
  const text = essay.essayText ?? "";
  const criteria =
    desk.review.rubric?.criteria.flatMap((line) => {
      if (!line.id) return [];
      const bounds = pointBounds(line);
      const mark = desk.review.marks.find((row) => row.criterionId === line.id);
      return [
        {
          id: line.id,
          name: line.name,
          min: bounds.min,
          max: bounds.max,
          aiMark: mark?.aiMark ?? null,
          finalMark: mark?.finalMark ?? null,
          confidence: mark?.confidence ?? essay.confidence,
          evidenceQuotes: Array.isArray(mark?.evidenceQuotes) ? mark.evidenceQuotes : [],
        },
      ];
    }) ?? [];
  const needsCopy =
    essay.status === "needs_fair_copy" ||
    essay.status === "fair_copy" ||
    essay.fairCopyState === "needed" ||
    essay.fairCopyState === "drafted";

  return (
    <>
      {query.error ? (
        <p className="banner" role="alert">
          {query.error}
        </p>
      ) : null}
      <ReviewDesk
        stackId={id}
        stackTitle={desk.review.stackTitle}
        essayId={essayId}
        studentName={essay.studentName}
        status={essay.status}
        secondLook={essay.secondLook}
        secondLookReason={essay.secondLookReason}
        text={text}
        notes={desk.review.notes.map((note) => ({
          id: note.id,
          text: note.text,
          anchoredPassage: note.anchoredPassage,
          author: note.author,
          criterionId: note.criterionId,
        }))}
        criteria={criteria}
        overallNote={essay.overallNote ?? ""}
        essays={desk.essays}
        comfort={desk.comfort}
        canvasLinked={desk.canvasLinked}
        nameVeil={desk.review.nameVeil}
        costLabel={formatCost(desk.review.cost)}
        needsCopy={needsCopy}
        canGrade={geminiConfigured() && Boolean(text) && !needsCopy}
        pullFlagDetail={essay.pullFlagDetail}
        gradingError={essay.gradingError}
        theme={theme}
      />
    </>
  );
}
