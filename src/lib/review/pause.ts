import { essayNumber, unsignedCount, type RailEssay } from "@/lib/review/rail";
import { minutesLeft, timeLeftCue } from "@/lib/review/time-left";

export function pauseConfirmation(input: {
  essays: RailEssay[];
  currentId: string;
}): string {
  const number = essayNumber(input.essays, input.currentId);
  const remaining = unsignedCount(input.essays);
  const minutes = minutesLeft({ remaining });
  const left = remaining === 1 ? "1 left for tomorrow" : `${remaining} left for tomorrow`;
  const time = minutes === 1 ? "about 1 minute" : `about ${minutes} minutes`;
  if (remaining <= 0) {
    return `Saved your spot at Essay ${number}. This stack is signed off.`;
  }
  return `Saved your spot at Essay ${number} — ${left}, ${time}`;
}

export function resumeEssayId(
  essays: RailEssay[],
  pausedSubmissionId: string | null | undefined,
): string | null {
  if (pausedSubmissionId && essays.some((essay) => essay.id === pausedSubmissionId)) {
    return pausedSubmissionId;
  }
  return (
    essays.find((essay) => essay.status !== "signed_off")?.id ?? essays[0]?.id ?? null
  );
}

export function resumeBannerCopy(input: {
  stackTitle: string;
  essays: RailEssay[];
  pausedSubmissionId: string | null | undefined;
}): string | null {
  if (!input.pausedSubmissionId) return null;
  const essayId = resumeEssayId(input.essays, input.pausedSubmissionId);
  if (!essayId) return null;
  const remaining = unsignedCount(input.essays);
  if (remaining <= 0) return null;
  return `Pick up where you left off in ${input.stackTitle}. ${timeLeftCue({ remaining })}.`;
}
