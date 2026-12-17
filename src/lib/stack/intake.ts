import { extractHandIn } from "@/lib/handin/extract";
import { extractPdfRange } from "@/lib/handin/pdf";
import { formatPageList, parsePagePlan } from "@/lib/handin/ranges";
import { isSparseText, readPdfText } from "@/lib/pdf/read";
import { classifyUpload } from "@/lib/rubric/filetype";
import { saveUpload } from "@/lib/storage";
import { buildEssayKey } from "@/lib/storage/key";
import { insertSubmission } from "@/lib/stack/store";

export const HAND_IN_MAX_BYTES = 20 * 1024 * 1024;

export async function addPastedEssay(input: {
  stackId: string;
  studentName: string;
  text: string;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const name = input.studentName.trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "Add the student’s name." };
  const text = input.text.replace(/^\uFEFF/, "").trim();
  const id = await insertSubmission({
    assignmentId: input.stackId,
    studentName: name,
    essayText: text || null,
    intake: "paste",
    sourceType: "paste",
    status: text ? "ready" : "unreadable",
    fairCopyState: "not_needed",
    intakeNote: text ? null : "This hand-in has no essay text.",
  });
  return { ok: true, id };
}

export async function addUploadedEssay(input: {
  stackId: string;
  studentName: string;
  filename: string;
  mime: string;
  data: Buffer;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const name = input.studentName.trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "Add the student’s name." };
  if (input.data.length > HAND_IN_MAX_BYTES) {
    return { ok: false, error: "That file is over 20 MB." };
  }
  const read = await extractHandIn(input);
  const key = buildEssayKey(input.filename);
  await saveUpload(key, input.data, input.mime || "application/octet-stream");
  const intake = intakeKind(input.filename, input.mime);
  const id = await insertSubmission({
    assignmentId: input.stackId,
    studentName: name,
    essayText: read.kind === "text" ? read.text : null,
    intake,
    sourceType: intake,
    status:
      read.kind === "text"
        ? "ready"
        : read.kind === "needs_fair_copy"
          ? "needs_fair_copy"
          : "unreadable",
    fairCopyState: read.kind === "needs_fair_copy" ? "needed" : "not_needed",
    fileKey: key,
    fileName: input.filename,
    fileMime: input.mime || "application/octet-stream",
    intakeNote: read.kind === "text" ? null : read.note,
  });
  return { ok: true, id };
}

export async function addSplitPdf(input: {
  stackId: string;
  filename: string;
  mime: string;
  data: Buffer;
  plan: string;
}): Promise<
  { ok: true; count: number; warning: string | null } | { ok: false; error: string }
> {
  if (input.data.length > HAND_IN_MAX_BYTES) {
    return { ok: false, error: "That file is over 20 MB." };
  }
  if (classifyUpload(input.filename, input.mime) !== "pdf") {
    return { ok: false, error: "Page ranges only work on a PDF." };
  }
  const pdf = await readPdfText(input.data);
  if (!pdf) return { ok: false, error: "This PDF couldn’t be opened." };
  const parsed = parsePagePlan(input.plan, pdf.pageCount);
  if (!parsed.ok) return parsed;

  for (const range of parsed.ranges) {
    const pages = pdf.pages.slice(range.start - 1, range.end);
    const sparse = isSparseText(pages);
    const text = pages.filter(Boolean).join("\n\n").trim();
    let stored: Buffer;
    try {
      stored = await extractPdfRange(input.data, range.start, range.end);
    } catch {
      return { ok: false, error: "Margin couldn’t split that PDF." };
    }
    const key = buildEssayKey(`${range.label}-${range.name}.pdf`);
    await saveUpload(key, stored, "application/pdf");
    await insertSubmission({
      assignmentId: input.stackId,
      studentName: range.name,
      essayText: sparse ? null : text,
      intake: "split",
      sourceType: "split",
      status: sparse ? "needs_fair_copy" : "ready",
      fairCopyState: sparse ? "needed" : "not_needed",
      fileKey: key,
      fileName: `${range.label}.pdf`,
      fileMime: "application/pdf",
      pageLabel: range.label,
      intakeNote: sparse
        ? "These pages look scanned or have almost no text. They need a Fair copy before First pass."
        : null,
    });
  }

  const warning =
    parsed.unassigned.length > 0
      ? `Pages ${formatPageList(parsed.unassigned)} were not given a name, so they were left out.`
      : null;
  return { ok: true, count: parsed.ranges.length, warning };
}

function intakeKind(filename: string, mime: string): string {
  const kind = classifyUpload(filename, mime);
  if (kind === "docx") return "docx";
  if (kind === "text") return "txt";
  if (kind === "pdf") return "pdf";
  if (kind === "image") return "image";
  return "file";
}
