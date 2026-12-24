import { canvasSafeFilename } from "@/lib/return/branding";

export function feedbackPdfFilename(studentName: string): string {
  const slug = studentName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  if (!slug) return "essay-feedback.pdf";
  return canvasSafeFilename(`${slug}-feedback.pdf`);
}

export function takeHomeZipName(stackTitle: string): string {
  const slug = stackTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${slug || "stack"}-feedback.zip`;
}
