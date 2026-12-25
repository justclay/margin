import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { renderPdfPages } from "@/lib/faircopy/pages";
import { getSubmission } from "@/lib/stack/store";
import { readUpload } from "@/lib/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Sign in again.", { status: 401 });
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) {
    return new NextResponse("Not found.", { status: 404 });
  }
  const essay = await getSubmission(id);
  if (!essay?.fileKey) return new NextResponse("Not found.", { status: 404 });
  const bytes = await readUpload(essay.fileKey);
  if (!bytes) return new NextResponse("Not found.", { status: 404 });
  const mime = essay.fileMime ?? "";
  const page = Math.max(
    1,
    Number(new URL(request.url).searchParams.get("page") ?? "1") || 1,
  );
  const meta = new URL(request.url).searchParams.get("meta") === "1";

  if (mime.startsWith("image/") && mime !== "image/heic" && mime !== "image/heif") {
    if (meta) return NextResponse.json({ pages: 1, kind: "image" });
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": mime,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const isPdf =
    mime === "application/pdf" || essay.fileName?.toLowerCase().endsWith(".pdf");
  if (!isPdf) {
    if (meta) return NextResponse.json({ pages: 0, kind: "file" });
    return new NextResponse("Not found.", { status: 404 });
  }
  const rendered = await renderPdfPages(bytes);
  if (!rendered) {
    if (meta) return NextResponse.json({ pages: 1, kind: "pdf" });
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Cache-Control": "private, no-store",
      },
    });
  }
  if (meta) return NextResponse.json({ pages: rendered.pages.length, kind: "pdf" });
  const chosen = rendered.pages[Math.min(page, rendered.pages.length) - 1];
  if (!chosen) return new NextResponse("Not found.", { status: 404 });
  return new NextResponse(new Uint8Array(chosen.data), {
    headers: {
      "Content-Type": chosen.mimeType,
      "Cache-Control": "private, no-store",
    },
  });
}
