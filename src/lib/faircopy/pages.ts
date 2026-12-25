import { heicToJpeg } from "@/lib/handin/extract";
import { readPdfText } from "@/lib/pdf/read";
import { imageMimeType, classifyUpload } from "@/lib/rubric/filetype";

const MAX_PAGES = 12;

export type PageImage = { mimeType: string; data: Buffer };

export async function pagesForTranscription(file: {
  filename: string;
  mime: string;
  data: Buffer;
}): Promise<
  { ok: true; pages: PageImage[]; note: string | null } | { ok: false; note: string }
> {
  const kind = classifyUpload(file.filename, file.mime);
  if (kind === "image") {
    const mime = imageMimeType(file.filename, file.mime);
    if (mime === "image/heic" || mime === "image/heif") {
      const jpeg = await heicToJpeg(file.data);
      if (!jpeg) {
        return {
          ok: false,
          note: "This HEIC photo couldn’t be opened. Save it as a JPG or PNG and add it again.",
        };
      }
      return { ok: true, pages: [{ mimeType: "image/jpeg", data: jpeg }], note: null };
    }
    return { ok: true, pages: [{ mimeType: mime, data: file.data }], note: null };
  }

  if (kind !== "pdf") {
    return { ok: false, note: "A fair copy needs a scanned PDF or a photo." };
  }

  const rendered = await renderPdfPages(file.data);
  if (rendered) return rendered;
  return {
    ok: true,
    pages: [{ mimeType: "application/pdf", data: file.data }],
    note: null,
  };
}

export async function renderPdfPages(
  data: Buffer,
): Promise<{ ok: true; pages: PageImage[]; note: string | null } | null> {
  try {
    const { getDocumentProxy, renderPageAsImage } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(data));
    const total = pdf.numPages || (await readPdfText(data))?.pageCount || 0;
    if (total < 1) return null;
    const count = Math.min(total, MAX_PAGES);
    const pages: PageImage[] = [];
    for (let page = 1; page <= count; page += 1) {
      const bytes = await renderPageAsImage(pdf, page, {
        format: "jpeg",
        quality: 0.82,
        scale: 1.35,
        canvasImport: () => import("@napi-rs/canvas"),
      });
      pages.push({ mimeType: "image/jpeg", data: Buffer.from(bytes) });
    }
    return {
      ok: true,
      pages,
      note:
        total > MAX_PAGES
          ? `Only the first ${MAX_PAGES} pages were sent for the fair copy. This file has ${total}.`
          : null,
    };
  } catch {
    return null;
  }
}
