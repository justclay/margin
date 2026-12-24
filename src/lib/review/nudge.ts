export const BREAK_AFTER_MS = 25 * 60 * 1000;

export function shouldShowBreakNudge(input: {
  enabled: boolean;
  startedAt: number;
  now: number;
  dismissed: boolean;
}): boolean {
  if (!input.enabled || input.dismissed) return false;
  return input.now - input.startedAt >= BREAK_AFTER_MS;
}

export const BREAK_NUDGE_COPY =
  "You've been reviewing for 25 minutes — good spot for a quick stretch.";
