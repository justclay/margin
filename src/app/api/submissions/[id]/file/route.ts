import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getSubmission } from "@/lib/stack/store";
import { readUpload } from "@/lib/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Sign in again.", { status: 401 });
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success)
    return new NextResponse("Not found.", { status: 404 });
  const essay = await getSubmission(id);
  if (!essay?.fileKey) return new NextResponse("Not found.", { status: 404 });
  const bytes = await readUpload(essay.fileKey);
  if (!bytes) return new NextResponse("Not found.", { status: 404 });
  const download = new URL(request.url).searchParams.get("download") === "1";
  const filename =
    (essay.fileName || "essay").replace(/[\r\n"]/g, "").slice(0, 120) || "essay";
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": essay.fileMime || "application/octet-stream",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
