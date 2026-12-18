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

/**
 * A separate stable model. `gemini-2.5-flash` now routes to `gemini-3.5-flash-lite`,
 * which is the default primary, so it cannot absorb a spike on that model.
 */
export const DEFAULT_GEMINI_FALLBACK_MODEL = "gemini-3.1-flash-lite";

const FALLBACK_RATES: Record<
  string,
  { inputPerMillion: number; outputPerMillion: number }
> = {
  "gemini-3.1-flash-lite": { inputPerMillion: 0.25, outputPerMillion: 1.5 },
  "gemini-3.5-flash-lite": { inputPerMillion: 0.3, outputPerMillion: 2.5 },
  "gemini-3.6-flash": { inputPerMillion: 0.75, outputPerMillion: 3.75 },
  "gemini-3.8-flash": { inputPerMillion: 0.75, outputPerMillion: 3.75 },
  "gemini-2.5-flash": { inputPerMillion: 0.3, outputPerMillion: 2.5 },
  "gemini-2.5-flash-lite": { inputPerMillion: 0.1, outputPerMillion: 0.4 },
};

export function geminiFallbackModel(primary = geminiModel()): string | null {
  const configured = process.env.GEMINI_FALLBACK_MODEL;
  const chosen =
    configured === undefined ? DEFAULT_GEMINI_FALLBACK_MODEL : configured.trim();
  if (!chosen || /^(off|none)$/i.test(chosen)) return null;
  if (chosen === primary.trim() || chosen === geminiModel()) return null;
  return chosen;
}

export function geminiFallbackRates(
  model = geminiFallbackModel() ?? DEFAULT_GEMINI_FALLBACK_MODEL,
): { inputPerMillion: number; outputPerMillion: number } {
  const known = FALLBACK_RATES[model] ??
    FALLBACK_RATES[DEFAULT_GEMINI_FALLBACK_MODEL] ?? {
      inputPerMillion: 0.25,
      outputPerMillion: 1.5,
    };
  return {
    inputPerMillion: readRate(
      "GEMINI_FALLBACK_INPUT_USD_PER_MILLION",
      known.inputPerMillion,
    ),
    outputPerMillion: readRate(
      "GEMINI_FALLBACK_OUTPUT_USD_PER_MILLION",
      known.outputPerMillion,
    ),
  };
}

function readRate(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw == null || raw.trim() === "") return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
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
