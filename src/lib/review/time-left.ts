export const DEFAULT_SECONDS_PER_ESSAY = 48;

export type TimeLeftInput = {
  remaining: number;
  signedOffThisSession?: number;
  elapsedMs?: number;
  defaultSecondsPerEssay?: number;
};

export function secondsPerEssay(input: TimeLeftInput): number {
  const fallback = input.defaultSecondsPerEssay ?? DEFAULT_SECONDS_PER_ESSAY;
  const signed = input.signedOffThisSession ?? 0;
  const elapsed = input.elapsedMs ?? 0;
  if (signed < 1 || elapsed < 8_000) return fallback;
  const pace = elapsed / 1000 / signed;
  return Math.min(180, Math.max(20, pace));
}

export function minutesLeft(input: TimeLeftInput): number {
  if (input.remaining <= 0) return 0;
  const seconds = input.remaining * secondsPerEssay(input);
  return Math.max(1, Math.round(seconds / 60));
}

export function timeLeftCue(input: TimeLeftInput): string {
  if (input.remaining <= 0) return "Every essay in this stack is signed off.";
  const essays =
    input.remaining === 1 ? "1 essay left" : `${input.remaining} essays left`;
  const minutes = minutesLeft(input);
  const time = minutes === 1 ? "about 1 minute" : `about ${minutes} minutes`;
  return `${essays} — ${time}`;
}
