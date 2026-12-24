export type RailEssay = {
  id: string;
  studentName: string;
  status: string;
  secondLook: boolean;
};

export type RailFilter = "all" | "needs_review" | "second_look";

export type RailPill = "Signed off" | "Reading now" | "Second look" | "Waiting";

export function reviewRailPill(essay: RailEssay, currentId: string | null): RailPill {
  if (essay.id === currentId && essay.status !== "signed_off") return "Reading now";
  if (essay.status === "signed_off") return "Signed off";
  if (essay.status === "second_look" || (essay.secondLook && essay.status === "graded")) {
    return "Second look";
  }
  return "Waiting";
}

export function needsReview(essay: RailEssay): boolean {
  return essay.status !== "signed_off";
}

export function isSecondLook(essay: RailEssay): boolean {
  return (
    essay.status !== "signed_off" &&
    (essay.status === "second_look" || (essay.secondLook && essay.status === "graded"))
  );
}

export function filterRail(essays: RailEssay[], filter: RailFilter): RailEssay[] {
  if (filter === "needs_review") return essays.filter(needsReview);
  if (filter === "second_look") return essays.filter(isSecondLook);
  return essays;
}

export function neighborEssay(
  essays: RailEssay[],
  currentId: string,
  direction: -1 | 1,
): RailEssay | null {
  const index = essays.findIndex((essay) => essay.id === currentId);
  if (index < 0) return essays[0] ?? null;
  return essays[index + direction] ?? null;
}

export function nextUnsignedEssay(
  essays: RailEssay[],
  currentId: string,
): RailEssay | null {
  const index = essays.findIndex((essay) => essay.id === currentId);
  const after = essays.slice(Math.max(0, index + 1));
  const before = index < 0 ? essays : essays.slice(0, index);
  return (
    after.find((essay) => essay.status !== "signed_off") ??
    before.find((essay) => essay.status !== "signed_off") ??
    null
  );
}

export function unsignedCount(essays: RailEssay[]): number {
  return essays.filter((essay) => essay.status !== "signed_off").length;
}

export function signedOffCount(essays: RailEssay[]): number {
  return essays.filter((essay) => essay.status === "signed_off").length;
}

export function essayNumber(essays: RailEssay[], currentId: string): number {
  const index = essays.findIndex((essay) => essay.id === currentId);
  return index < 0 ? 1 : index + 1;
}
