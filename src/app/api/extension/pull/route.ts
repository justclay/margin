import { pullRequestSchema } from "@/lib/extension/schema";
import { extensionJson, extensionOptions, requireDevice } from "@/lib/extension/http";
import { pullCanvasStack } from "@/lib/extension/pull";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export function OPTIONS(request: Request) {
  return extensionOptions(request);
}

export async function POST(request: Request) {
  const auth = await requireDevice(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return extensionJson(
      request,
      { ok: false, error: "Send the Canvas pull as JSON." },
      400,
    );
  }
  const parsed = pullRequestSchema.safeParse(body);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .slice(0, 4)
      .map((issue) => issue.path.join(".") || "pull")
      .join(", ");
    return extensionJson(
      request,
      { ok: false, error: `The pull was missing ${detail}.` },
      400,
    );
  }

  const origin = publicOrigin(request);
  const pulled = await pullCanvasStack({
    payload: parsed.data,
    userId: auth.identity.user.id,
    canvasDomains: auth.identity.canvasDomains,
    origin,
  });
  if (!pulled.ok) {
    return extensionJson(request, { ok: false, error: pulled.error }, pulled.status);
  }
  return extensionJson(request, { ok: true, ...pulled.result });
}

function publicOrigin(request: Request): string {
  const configured = process.env.MARGIN_PUBLIC_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  const url = new URL(request.url);
  const forwarded = request.headers.get("x-forwarded-host");
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  if (forwarded) return `${proto}://${forwarded}`;
  return url.origin;
}
