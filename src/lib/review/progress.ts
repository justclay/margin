export type FirstPassPhase = "queued" | "grading" | "ready" | "second_look" | "other";

export function firstPassPhase(status: string, secondLook = false): FirstPassPhase {
  if (status === "ready") return "queued";
  if (status === "grading") return "grading";
  if (status === "second_look" || (secondLook && status === "graded")) {
    return "second_look";
  }
  if (status === "graded" || status === "signed_off") return "ready";
  return "other";
}

export function firstPassPhaseLabel(phase: FirstPassPhase): string {
  if (phase === "queued") return "Queued";
  if (phase === "grading") return "Grading";
  if (phase === "ready") return "Ready";
  if (phase === "second_look") return "Second look";
  return "Waiting";
}

export function canOpenFinishedEssay(status: string): boolean {
  return status === "graded" || status === "second_look" || status === "signed_off";
}

export function firstPassStillRunning(essays: { status: string }[]): boolean {
  return essays.some((essay) => essay.status === "ready" || essay.status === "grading");
}
