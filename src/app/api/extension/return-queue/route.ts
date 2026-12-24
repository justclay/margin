import { domainIsAllowed, normalizeCanvasDomain } from "@/lib/canvas/domains";
import { extensionJson, extensionOptions, requireDevice } from "@/lib/extension/http";
import { returnQueueQuerySchema } from "@/lib/extension/return-schema";
import { findStackForCanvasAssignment, loadReturnPayload } from "@/lib/return/payload";

export const dynamic = "force-dynamic";

export function OPTIONS(request: Request) {
  return extensionOptions(request);
}

export async function GET(request: Request) {
  const auth = await requireDevice(request);
  if (!auth.ok) return auth.response;
  const url = new URL(request.url);
  const parsed = returnQueueQuerySchema.safeParse({
    canvasDomain: url.searchParams.get("canvasDomain") ?? "",
    courseId: url.searchParams.get("courseId") ?? "",
    assignmentId: url.searchParams.get("assignmentId") ?? "",
    retryFailed: url.searchParams.get("retry") === "failed",
    includeReturned: url.searchParams.get("includeReturned") === "1",
  });
  if (!parsed.success) {
    return extensionJson(
      request,
      { ok: false, error: "Name the Canvas course and assignment to return." },
      400,
    );
  }
  const domain = normalizeCanvasDomain(parsed.data.canvasDomain);
  if (!domainIsAllowed(domain, auth.identity.canvasDomains)) {
    return extensionJson(
      request,
      { ok: false, error: "That Canvas site is not on the allowed list in Settings." },
      403,
    );
  }
  const stackId = await findStackForCanvasAssignment({
    canvasDomain: domain,
    canvasCourseId: parsed.data.courseId,
    canvasAssignmentId: parsed.data.assignmentId,
  });
  if (!stackId) {
    return extensionJson(
      request,
      { ok: false, error: "Pull this assignment into Margin before returning marks." },
      404,
    );
  }
  const payload = await loadReturnPayload({
    stackId,
    retryFailedOnly: parsed.data.retryFailed,
    includeReturned: parsed.data.includeReturned,
  });
  if (!payload) {
    return extensionJson(
      request,
      { ok: false, error: "That stack is not on the desk." },
      404,
    );
  }
  return extensionJson(request, { ok: true, ...payload });
}
