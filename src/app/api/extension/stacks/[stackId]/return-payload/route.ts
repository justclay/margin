import { z } from "zod";
import { domainIsAllowed, normalizeCanvasDomain } from "@/lib/canvas/domains";
import { extensionJson, extensionOptions, requireDevice } from "@/lib/extension/http";
import { loadReturnPayload } from "@/lib/return/payload";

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
  if (!z.uuid().safeParse(stackId).success) {
    return extensionJson(
      request,
      { ok: false, error: "That stack is not on the desk." },
      404,
    );
  }
  const url = new URL(request.url);
  const payload = await loadReturnPayload({
    stackId,
    retryFailedOnly: url.searchParams.get("retry") === "failed",
    includeReturned: url.searchParams.get("includeReturned") === "1",
    submissionIds: url.searchParams.getAll("submissionId"),
  });
  if (!payload) {
    return extensionJson(
      request,
      { ok: false, error: "That stack is not on the desk." },
      404,
    );
  }
  if (
    payload.canvasDomain &&
    !domainIsAllowed(
      normalizeCanvasDomain(payload.canvasDomain),
      auth.identity.canvasDomains,
    )
  ) {
    return extensionJson(
      request,
      { ok: false, error: "That Canvas site is not on the allowed list in Settings." },
      403,
    );
  }
  return extensionJson(request, { ok: true, ...payload });
}
