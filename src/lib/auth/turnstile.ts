import { turnstileStatus } from "@/lib/env";

export type TurnstileResult = "ok" | "skipped" | "failed" | "incomplete";

export async function verifyTurnstile(
  token: string,
  ip: string,
): Promise<TurnstileResult> {
  const status = turnstileStatus();
  if (status === "off") return "skipped";
  if (status === "incomplete") return "incomplete";
  if (!token) return "failed";

  const secret = process.env.TURNSTILE_SECRET_KEY ?? "";
  const body = new URLSearchParams({ secret, response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);

  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body,
      },
    );
    if (!response.ok) return "failed";
    const data = (await response.json()) as { success?: boolean };
    return data.success ? "ok" : "failed";
  } catch {
    return "failed";
  }
}
