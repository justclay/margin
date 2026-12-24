import { pairRequestSchema } from "@/lib/extension/schema";
import { exchangePairingCode } from "@/lib/extension/pairing";
import { extensionJson, extensionOptions } from "@/lib/extension/http";

export const dynamic = "force-dynamic";

export function OPTIONS(request: Request) {
  return extensionOptions(request);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return extensionJson(
      request,
      { ok: false, error: "Send a JSON pairing request." },
      400,
    );
  }
  const parsed = pairRequestSchema.safeParse(body);
  if (!parsed.success) {
    return extensionJson(
      request,
      { ok: false, error: "Enter the pairing code and a device name." },
      400,
    );
  }
  const result = await exchangePairingCode(parsed.data);
  if (!result.ok) {
    return extensionJson(request, { ok: false, error: result.error }, result.status);
  }
  return extensionJson(request, {
    ok: true,
    token: result.token,
    user: result.user,
    canvasDomains: result.canvasDomains,
  });
}
