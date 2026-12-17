import { classifyUpload, imageMimeType } from "@/lib/rubric/filetype";
import type { PreparedRubric } from "@/lib/rubric/types";

const PDF_TEXT_ENOUGH = 80;

export async function prepareRubricInput(file: {
  filename: string;
  mime: string;
  data: Buffer;
}): Promise<PreparedRubric> {
  const kind = classifyUpload(file.filename, file.mime);
  if (!kind) {
    throw new Error(
      "Margin can read a PDF, a .docx, a plain text file, or a JPG, PNG, or HEIC photo.",
    );
  }

  if (kind === "text") {
    const text = file.data
      .toString("utf8")
      .replace(/^\uFEFF/, "")
      .trim();
    if (!text) throw new Error("That text file is empty.");
    return { kind: "text", text, filename: file.filename };
  }

  if (kind === "docx") {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer: file.data });
    const text = result.value.trim();
    if (!text) throw new Error("Margin couldn’t find words in that Word file.");
    return { kind: "text", text, filename: file.filename };
  }

  if (kind === "pdf") {
    const text = await pdfText(file.data);
    if (text.length >= PDF_TEXT_ENOUGH) {
      return { kind: "text", text, filename: file.filename };
    }
    return {
      kind: "file",
      filename: file.filename,
      mimeType: "application/pdf",
      data: file.data,
    };
  }

  return {
    kind: "file",
    filename: file.filename,
    mimeType: imageMimeType(file.filename, file.mime),
    data: file.data,
  };
}

async function pdfText(data: Buffer): Promise<string> {
  try {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(data));
    const extracted = await extractText(pdf, { mergePages: true });
    return extracted.text.trim();
  } catch {
    return "";
  }
}
