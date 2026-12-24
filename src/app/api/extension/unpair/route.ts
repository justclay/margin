import { extensionJson, extensionOptions, requireDevice } from "@/lib/extension/http";
import { revokeDeviceToken } from "@/lib/extension/pairing";

export const dynamic = "force-dynamic";

export function OPTIONS(request: Request) {
  return extensionOptions(request);
}

export async function POST(request: Request) {
  const auth = await requireDevice(request);
  if (!auth.ok) return auth.response;
  await revokeDeviceToken(auth.token);
  return extensionJson(request, { ok: true });
}
