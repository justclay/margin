import { PDFDocument } from "pdf-lib";

export async function pdfPageCount(data: Buffer): Promise<number | null> {
  try {
    const doc = await PDFDocument.load(data, { ignoreEncryption: true });
    return doc.getPageCount();
  } catch {
    return null;
  }
}

export async function extractPdfRange(
  data: Buffer,
  start: number,
  end: number,
): Promise<Buffer> {
  const source = await PDFDocument.load(data);
  const out = await PDFDocument.create();
  const indices: number[] = [];
  for (let page = start; page <= end; page += 1) indices.push(page - 1);
  const pages = await out.copyPages(source, indices);
  for (const page of pages) out.addPage(page);
  return Buffer.from(await out.save());
}
