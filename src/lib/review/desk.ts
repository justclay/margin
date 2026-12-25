import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { comments, grades, settings } from "@/lib/db/schema";
import { pointBounds } from "@/lib/marks/sum";
import { comfortFromSettings, type ComfortPrefs } from "@/lib/review/comfort";
import { selectBrightSpots, type BrightSpot } from "@/lib/review/bright-spots";
import { stackIsFinished } from "@/lib/review/finish";
import type { RailEssay } from "@/lib/review/rail";
import { ensureSettings, SETTINGS_ID } from "@/lib/settings";
import {
  getReview,
  getStack,
  listStackEssays,
  stackRubric,
  type ReviewModel,
} from "@/lib/stack/store";

export type ReviewDeskModel = {
  review: ReviewModel;
  essays: RailEssay[];
  comfort: ComfortPrefs;
  pausedSubmissionId: string | null;
  canvasLinked: boolean;
  finished: boolean;
  brightSpots: BrightSpot[];
};

export async function getReviewDesk(
  stackId: string,
  essayId: string,
): Promise<ReviewDeskModel | null> {
  const review = await getReview(stackId, essayId);
  if (!review) return null;
  const stack = await getStack(stackId);
  if (!stack) return null;
  const essays = stack.essays.map((essay) => ({
    id: essay.id,
    studentName: essay.studentName,
    status: essay.status,
    secondLook: essay.secondLook,
  }));
  return {
    review,
    essays,
    comfort: comfortFromSettings(await ensureSettings()),
    pausedSubmissionId: stack.pausedSubmissionId,
    canvasLinked: Boolean(stack.canvasAssignmentId),
    finished: stackIsFinished(essays),
    brightSpots: await loadBrightSpots(stackId),
  };
}

export async function loadBrightSpots(stackId: string): Promise<BrightSpot[]> {
  const stack = await getStack(stackId);
  const loaded = await stackRubric(stackId);
  if (!stack || !loaded) return [];
  const essayIds = stack.essays.map((essay) => essay.id);
  if (essayIds.length === 0) return [];
  const db = getDb();
  const markRows = await db
    .select()
    .from(grades)
    .where(inArray(grades.submissionId, essayIds));
  const noteRows = await db
    .select()
    .from(comments)
    .where(inArray(comments.submissionId, essayIds));
  const bounds = new Map(
    loaded.rubric.criteria
      .filter((line) => line.id)
      .map((line) => [
        line.id as string,
        { name: line.name, max: pointBounds(line).max },
      ]),
  );
  return selectBrightSpots(
    stack.essays.map((essay) => ({
      essayId: essay.id,
      studentName: essay.studentName,
      marks: markRows
        .filter((mark) => mark.submissionId === essay.id)
        .map((mark) => {
          const line = bounds.get(mark.criterionId);
          return {
            criterionName: line?.name ?? "Mark",
            finalMark: mark.finalMark,
            max: line?.max ?? 0,
            evidenceQuotes: Array.isArray(mark.evidenceQuotes) ? mark.evidenceQuotes : [],
          };
        }),
      notes: noteRows
        .filter((note) => note.submissionId === essay.id)
        .map((note) => ({
          text: note.text,
          anchoredPassage: note.anchoredPassage,
        })),
    })),
  );
}

export async function stackEssayStatuses(stackId: string) {
  return listStackEssays(stackId);
}

export async function saveComfortSettings(input: {
  readingSize?: string;
  readingFont?: string;
  breakNudges?: boolean;
}): Promise<ComfortPrefs> {
  const current = comfortFromSettings(await ensureSettings());
  const next = comfortFromSettings({
    readingSize: input.readingSize ?? current.readingSize,
    readingFont: input.readingFont ?? current.readingFont,
    breakNudges: input.breakNudges ?? current.breakNudges,
  });
  await getDb()
    .update(settings)
    .set({
      readingSize: next.readingSize,
      readingFont: next.readingFont,
      breakNudges: next.breakNudges,
      updatedAt: new Date(),
    })
    .where(eq(settings.id, SETTINGS_ID));
  return next;
}
