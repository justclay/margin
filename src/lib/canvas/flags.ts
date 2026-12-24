export const PULL_FLAGS = [
  "missing_essay",
  "empty_attachment",
  "unreadable_file",
  "google_doc_link_only",
  "signed_off_resubmission",
] as const;

export type PullFlag = (typeof PULL_FLAGS)[number];

export function pullFlagLabel(flag: string | null | undefined): string | null {
  if (flag === "missing_essay") return "No essay";
  if (flag === "empty_attachment") return "Empty attachment";
  if (flag === "unreadable_file") return "Unreadable file";
  if (flag === "google_doc_link_only") return "Google Doc link only";
  if (flag === "signed_off_resubmission") return "New turn-in after sign off";
  return flag ? flag.replaceAll("_", " ") : null;
}
