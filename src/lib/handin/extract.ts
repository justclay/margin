import { classifyUpload, imageMimeType } from "@/lib/rubric/filetype";
import { isSparseText, readPdfText } from "@/lib/pdf/read";

export type HandInRead =
  | { kind: "text"; text: string }
  | { kind: "needs_fair_copy"; note: string }
  | { kind: "unreadable"; note: string };

const ESSAY_TYPES =
  "Margin can read a PDF, a .docx, a plain text file, or a JPG, PNG, WebP, or HEIC photo.";

export async function extractHandIn(file: {
  filename: string;
  mime: string;
  data: Buffer;
}): Promise<HandInRead> {
  if (file.data.length === 0) {
    return { kind: "unreadable", note: "That file is empty." };
  }
  const kind = classifyUpload(file.filename, file.mime);
  if (!kind) return { kind: "unreadable", note: ESSAY_TYPES };

  if (kind === "text") {
    const text = file.data
      .toString("utf8")
      .replace(/^\uFEFF/, "")
      .trim();
    if (!text) return { kind: "unreadable", note: "That text file has no essay in it." };
    return { kind: "text", text };
  }

  if (kind === "docx") {
    try {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer: file.data });
      const text = result.value.trim();
      if (!text) {
        return {
          kind: "unreadable",
          note: "Margin couldn’t find words in that Word file.",
        };
      }
      return { kind: "text", text };
    } catch {
      return { kind: "unreadable", note: "That Word file couldn’t be opened." };
    }
  }

  if (kind === "pdf") {
    const pdf = await readPdfText(file.data);
    if (!pdf) return { kind: "unreadable", note: "This PDF couldn’t be opened." };
    if (isSparseText(pdf.pages)) {
      return {
        kind: "needs_fair_copy",
        note: "This PDF looks scanned or has almost no text. It needs a Fair copy before First pass.",
      };
    }
    return { kind: "text", text: pdf.text };
  }

  const mime = imageMimeType(file.filename, file.mime);
  if (mime === "image/heic" || mime === "image/heif") {
    const jpeg = await heicToJpeg(file.data);
    if (!jpeg) {
      return {
        kind: "unreadable",
        note: "This HEIC photo couldn’t be opened. Save it as a JPG or PNG and add it again. The original file is kept.",
      };
    }
  }
  return {
    kind: "needs_fair_copy",
    note: "This is a photo or scan. It needs a Fair copy before First pass.",
  };
}

export async function heicToJpeg(data: Buffer): Promise<Buffer | null> {
  try {
    const loaded = await import("heic-convert");
    const convert = loaded.default;
    const output = await convert({
      buffer: data,
      format: "JPEG",
      quality: 0.85,
    });
    const jpeg = Buffer.from(output);
    return jpeg.length > 0 ? jpeg : null;
  } catch {
    return null;
  }
}
