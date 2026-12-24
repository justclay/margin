import { classifyUpload } from "@/lib/rubric/filetype";
import {
  essayBasename,
  shouldSkipZipEntry,
  studentNameFromFilename,
} from "@/lib/handin/names";
import { readZip } from "@/lib/zip/archive";

export type ZipPreviewItem = {
  filename: string;
  suggestedName: string;
  mime: string;
  size: number;
};

export function previewZipHandIn(data: Buffer):
  | {
      ok: true;
      items: ZipPreviewItem[];
      files: { filename: string; mime: string; data: Buffer }[];
    }
  | { ok: false; error: string } {
  let entries;
  try {
    entries = readZip(data);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "That ZIP file could not be read.",
    };
  }
  const files: { filename: string; mime: string; data: Buffer }[] = [];
  const items: ZipPreviewItem[] = [];
  for (const entry of entries) {
    if (shouldSkipZipEntry(entry.name)) continue;
    const filename = essayBasename(entry.name);
    const mime = mimeFromName(filename);
    if (!classifyUpload(filename, mime)) continue;
    files.push({ filename, mime, data: entry.data });
    items.push({
      filename,
      suggestedName: studentNameFromFilename(filename),
      mime,
      size: entry.data.length,
    });
  }
  if (items.length === 0) {
    return {
      ok: false,
      error: "That ZIP did not contain a PDF, Word, text, or photo essay.",
    };
  }
  return { ok: true, items, files };
}

function mimeFromName(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (lower.endsWith(".txt")) return "text/plain";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".heic")) return "image/heic";
  if (lower.endsWith(".heif")) return "image/heif";
  return "image/jpeg";
}
