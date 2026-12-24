import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { feedbackPdfForEssay } from "@/lib/return/load-pdf";
import {
  canvasGradebookCsv,
  scoreSheetCsv,
  signedOffPdfZip,
  stackBackupJson,
} from "@/lib/takehome/export";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; kind: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Sign in again.", { status: 401 });
  const { id, kind } = await context.params;
  if (!z.uuid().safeParse(id).success) {
    return new NextResponse("Not found.", { status: 404 });
  }

  if (kind === "gradebook.csv") {
    const csv = await canvasGradebookCsv(id);
    if (csv == null) return new NextResponse("Not found.", { status: 404 });
    return fileResponse(csv, "text/csv; charset=utf-8", "gradebook.csv");
  }
  if (kind === "scores.csv") {
    const csv = await scoreSheetCsv(id);
    if (csv == null) return new NextResponse("Not found.", { status: 404 });
    return fileResponse(csv, "text/csv; charset=utf-8", "score-sheet.csv");
  }
  if (kind === "backup.json") {
    const backup = await stackBackupJson(id);
    if (backup == null) return new NextResponse("Not found.", { status: 404 });
    return fileResponse(
      `${JSON.stringify(backup, null, 2)}\n`,
      "application/json; charset=utf-8",
      "stack-backup.json",
    );
  }
  if (kind === "feedback.zip") {
    const zip = await signedOffPdfZip(id);
    if (!zip) return new NextResponse("Not found.", { status: 404 });
    return new NextResponse(new Uint8Array(zip.bytes), {
      headers: downloadHeaders("application/zip", zip.filename),
    });
  }
  if (kind === "feedback.pdf") {
    const essayId = new URL(request.url).searchParams.get("essayId") ?? "";
    if (!z.uuid().safeParse(essayId).success) {
      return new NextResponse("Not found.", { status: 404 });
    }
    const pdf = await feedbackPdfForEssay({ stackId: id, submissionId: essayId });
    if (!pdf.ok) return new NextResponse(pdf.error, { status: pdf.status });
    return new NextResponse(Buffer.from(pdf.bytes), {
      headers: downloadHeaders("application/pdf", pdf.filename),
    });
  }
  return new NextResponse("Not found.", { status: 404 });
}

function fileResponse(body: string, type: string, filename: string) {
  return new NextResponse(body, { headers: downloadHeaders(type, filename) });
}

function downloadHeaders(type: string, filename: string) {
  return {
    "Content-Type": type,
    "Content-Disposition": `attachment; filename="${filename.replace(/"/g, "")}"`,
    "Cache-Control": "private, no-store",
  };
}
