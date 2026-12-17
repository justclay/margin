const IMAGES = new Set(["jpg", "jpeg", "png", "webp", "heic", "heif"]);

export type UploadKind = "pdf" | "docx" | "text" | "image";

export function fileExtension(filename: string): string {
  const parts = filename.toLowerCase().split(".");
  return parts.length > 1 ? (parts.pop() ?? "") : "";
}

export function classifyUpload(filename: string, mime: string): UploadKind | null {
  const extension = fileExtension(filename);
  const type = mime.toLowerCase();
  if (extension === "pdf" || type === "application/pdf") return "pdf";
  if (
    extension === "docx" ||
    type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "docx";
  }
  if (extension === "txt" || type === "text/plain") return "text";
  if (
    IMAGES.has(extension) ||
    type === "image/jpeg" ||
    type === "image/png" ||
    type === "image/webp" ||
    type === "image/heic" ||
    type === "image/heif"
  ) {
    return "image";
  }
  return null;
}

export function imageMimeType(filename: string, mime: string): string {
  const type = mime.toLowerCase();
  if (
    type === "image/jpeg" ||
    type === "image/png" ||
    type === "image/webp" ||
    type === "image/heic" ||
    type === "image/heif"
  ) {
    return type;
  }
  const extension = fileExtension(filename);
  if (extension === "png") return "image/png";
  if (extension === "webp") return "image/webp";
  if (extension === "heic") return "image/heic";
  if (extension === "heif") return "image/heif";
  return "image/jpeg";
}
