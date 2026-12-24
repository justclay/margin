import { z } from "zod";
import { extensionJson, extensionOptions, requireDevice } from "@/lib/extension/http";
import { returnStatusSchema } from "@/lib/extension/return-schema";
import { recordReturnStatus } from "@/lib/return/status";

export const dynamic = "force-dynamic";

export function OPTIONS(request: Request) {
  return extensionOptions(request);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ stackId: string }> },
) {
  const auth = await requireDevice(request);
  if (!auth.ok) return auth.response;
  const { stackId } = await context.params;
  if (!z.uuid().safeParse(stackId).success) {
    return extensionJson(
      request,
      { ok: false, error: "That stack is not on the desk." },
      404,
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return extensionJson(
      request,
      { ok: false, error: "Send the return status as JSON." },
      400,
    );
  }
  const parsed = returnStatusSchema.safeParse(body);
  if (!parsed.success) {
    return extensionJson(
      request,
      { ok: false, error: "The return status was missing a student result." },
      400,
    );
  }
  const saved = await recordReturnStatus({
    stackId,
    submissionId: parsed.data.submissionId,
    status: parsed.data.status,
    error: parsed.data.error,
    httpStatus: parsed.data.httpStatus,
    postedGrade: parsed.data.postedGrade,
    withPdf: parsed.data.withPdf,
  });
  if (!saved.ok) {
    return extensionJson(request, { ok: false, error: saved.error }, 404);
  }
  return extensionJson(request, { ok: true });
}
