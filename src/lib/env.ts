export function databaseUrl(): string {
  const direct = process.env.DATABASE_URL?.trim();
  if (direct) return direct;

  const host = process.env.DB_HOST?.trim();
  const port = process.env.DB_PORT?.trim();
  const name = process.env.DB_DATABASE?.trim();
  const user = process.env.DB_USERNAME?.trim();
  const password = process.env.DB_PASSWORD ?? "";
  if (host && port && name && user && password) {
    const hostPart = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
    return `mysql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${hostPart}:${port}/${encodeURIComponent(name)}`;
  }
  return "";
}

export function geminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function geminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
}

export function geminiThinkingLevel(): string | null {
  const level = process.env.GEMINI_THINKING_LEVEL?.trim() || "MINIMAL";
  if (level.toLowerCase() === "off" || level.toLowerCase() === "none") return null;
  return level;
}

export function geminiRates(): { inputPerMillion: number; outputPerMillion: number } {
  const input = Number(process.env.GEMINI_INPUT_USD_PER_MILLION ?? "0.3");
  const output = Number(process.env.GEMINI_OUTPUT_USD_PER_MILLION ?? "2.5");
  return {
    inputPerMillion: Number.isFinite(input) ? input : 0.3,
    outputPerMillion: Number.isFinite(output) ? output : 2.5,
  };
}

export function turnstileStatus(): "ready" | "off" | "incomplete" {
  const site = Boolean(process.env.TURNSTILE_SITE_KEY?.trim());
  const secret = Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());
  if (site && secret) return "ready";
  if (!site && !secret) return "off";
  return "incomplete";
}

export function r2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID?.trim() &&
    process.env.R2_ACCESS_KEY_ID?.trim() &&
    process.env.R2_SECRET_ACCESS_KEY?.trim() &&
    process.env.R2_BUCKET?.trim(),
  );
}

export function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET ?? "";
  if (secret.length < 16) {
    throw new Error("SESSION_SECRET must be at least 16 characters.");
  }
  return secret;
}

export function sessionSecretReady(): boolean {
  return (process.env.SESSION_SECRET ?? "").length >= 16;
}
