import { extensionJson, extensionOptions, requireDevice } from "@/lib/extension/http";

export const dynamic = "force-dynamic";

export function OPTIONS(request: Request) {
  return extensionOptions(request);
}

export async function GET(request: Request) {
  const auth = await requireDevice(request);
  if (!auth.ok) return auth.response;
  return extensionJson(request, {
    ok: true,
    user: auth.identity.user,
    canvasDomains: auth.identity.canvasDomains,
  });
}
