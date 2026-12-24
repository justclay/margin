import { authenticateDeviceToken } from "@/lib/extension/pairing";
import { readBearerToken } from "@/lib/extension/tokens";

export function extensionCorsHeaders(request: Request): HeadersInit {
  const origin = request.headers.get("origin") ?? "";
  const allow =
    origin.startsWith("chrome-extension://") || origin.startsWith("http://localhost")
      ? origin
      : "*";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    Vary: "Origin",
  };
}

export function extensionJson(request: Request, body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: extensionCorsHeaders(request) });
}

export function extensionOptions(request: Request): Response {
  return new Response(null, { status: 204, headers: extensionCorsHeaders(request) });
}

export async function requireDevice(request: Request) {
  const token = readBearerToken(request.headers.get("authorization"));
  const identity = await authenticateDeviceToken(token);
  if (!identity) {
    return {
      ok: false as const,
      response: extensionJson(
        request,
        {
          ok: false,
          error: "This extension is not paired, or the pairing was revoked.",
        },
        401,
      ),
    };
  }
  return { ok: true as const, identity, token: token as string };
}
