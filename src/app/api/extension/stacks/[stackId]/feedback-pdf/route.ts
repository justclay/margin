import { z } from "zod";
import {
  extensionCorsHeaders,
  extensionJson,
  extensionOptions,
  requireDevice,
} from "@/lib/extension/http";
import { feedbackPdfForEssay } from "@/lib/return/load-pdf";

export const dynamic = "force-dynamic";

export function OPTIONS(request: Request) {
  return extensionOptions(request);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ stackId: string }> },
) {
  const auth = await requireDevice(request);
  if (!auth.ok) return auth.response;
  const { stackId } = await context.params;
  const submissionId = new URL(request.url).searchParams.get("submissionId") ?? "";
  if (!z.uuid().safeParse(stackId).success || !z.uuid().safeParse(submissionId).success) {
    return extensionJson(
      request,
      { ok: false, error: "That essay is not in this stack." },
      404,
    );
  }
  const pdf = await feedbackPdfForEssay({ stackId, submissionId });
  if (!pdf.ok) {
    return extensionJson(request, { ok: false, error: pdf.error }, pdf.status);
  }
  return new Response(Buffer.from(pdf.bytes), {
    status: 200,
    headers: {
      ...extensionCorsHeaders(request),
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${pdf.filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
