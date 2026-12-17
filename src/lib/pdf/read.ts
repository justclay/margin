export type PdfText = {
  pageCount: number;
  pages: string[];
  text: string;
};

export async function readPdfText(data: Buffer): Promise<PdfText | null> {
  try {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(data));
    const extracted = await extractText(pdf, { mergePages: false });
    const pages = (Array.isArray(extracted.text) ? extracted.text : [extracted.text]).map(
      (page) => page.replace(/\s+\n/g, "\n").trim(),
    );
    return {
      pageCount: extracted.totalPages || pages.length,
      pages,
      text: pages.filter(Boolean).join("\n\n").trim(),
    };
  } catch {
    return null;
  }
}

export function isSparseText(pages: string[]): boolean {
  const text = pages.join(" ").replace(/\s+/g, " ").trim();
  if (pages.length === 0 || text.length < 40) return true;
  const thin = pages.filter((page) => page.trim().length < 20).length;
  return thin / pages.length >= 0.6 && text.length < 200;
}
