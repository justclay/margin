import { classifyUpload } from "@/lib/rubric/filetype";

export async function essayTextFromFile(file: {
  filename: string;
  mime: string;
  data: Buffer;
}): Promise<string> {
  const kind = classifyUpload(file.filename, file.mime);
  if (kind === "text") {
    const text = file.data
      .toString("utf8")
      .replace(/^\uFEFF/, "")
      .trim();
    if (!text) throw new Error("That text file is empty.");
    return text;
  }
  if (kind === "docx") {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer: file.data });
    const text = result.value.trim();
    if (!text) throw new Error("Margin couldn’t find words in that Word file.");
    return text;
  }
  if (kind === "pdf") {
    try {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(file.data));
      const extracted = await extractText(pdf, { mergePages: true });
      const text = extracted.text.trim();
      if (text.length >= 40) return text;
    } catch {
      // Fall through to the same message as a photo.
    }
    throw new Error(
      "That PDF doesn’t have a text layer. Paste the essay, or export it as text.",
    );
  }
  throw new Error(
    "For an essay, use a .txt, .docx, or PDF with a text layer. Or paste it.",
  );
}
