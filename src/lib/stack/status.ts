export type StackStatus =
  "open" | "hand_in" | "fair_copy" | "first_pass" | "review" | "signed_off";

export function deriveStackStatus(statuses: string[]): StackStatus {
  if (statuses.length === 0) return "open";
  if (statuses.some((status) => status === "grading")) return "first_pass";
  if (statuses.every((status) => status === "signed_off")) return "signed_off";
  if (
    statuses.some(
      (status) =>
        status === "graded" || status === "signed_off" || status === "second_look",
    )
  ) {
    return "review";
  }
  if (statuses.some((status) => status === "needs_fair_copy" || status === "fair_copy")) {
    return "fair_copy";
  }
  return "hand_in";
}

export function stackStatusLabel(status: StackStatus): string {
  if (status === "open") return "Open";
  if (status === "hand_in") return "Hand-in";
  if (status === "fair_copy") return "Fair copy";
  if (status === "first_pass") return "First pass";
  if (status === "review") return "Review";
  return "Signed off";
}

export function essayStatusLabel(status: string, secondLook: boolean): string {
  if (status === "signed_off") return "Signed off";
  if (status === "second_look" || (secondLook && status === "graded"))
    return "Second look";
  if (status === "graded") return "Review";
  if (status === "grading") return "First pass";
  if (status === "ready") return "Ready";
  if (status === "fair_copy") return "Fair copy check";
  if (status === "needs_fair_copy") return "Needs a fair copy";
  if (status === "unreadable") return "Unreadable";
  return "Hand-in";
}
