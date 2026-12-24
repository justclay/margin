const MARGIN_URL =
  /https?:\/\/[^\s)]*(?:margin|hollow-briars)[^\s)]*|\/stacks\/[0-9a-f-]{36}[^\s]*/gi;
const MARGIN_BRAND =
  /\b(?:graded with margin|returned (?:with|by|from) margin|margin notes? from margin)\b/gi;

export function stripCanvasComment(text: string): string {
  return text
    .replace(MARGIN_URL, "")
    .replace(MARGIN_BRAND, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function containsMarginBreadcrumb(value: string): boolean {
  const lower = value.toLowerCase();
  if (lower.includes("graded with margin")) return true;
  if (lower.includes("creator: margin") || lower.includes("producer: margin")) {
    return true;
  }
  if (/https?:\/\/[^\s]*margin/i.test(value)) return true;
  if (/\bmargin-[\w.-]+/i.test(value)) return true;
  return false;
}

export function canvasSafeFilename(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/margin[-_]?/g, "")
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 80);
  if (!cleaned || cleaned === "pdf") return "essay-feedback.pdf";
  return cleaned.endsWith(".pdf") ? cleaned : `${cleaned}.pdf`;
}
