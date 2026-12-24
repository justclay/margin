import { createHash, randomBytes } from "node:crypto";
import { sessionSecret } from "@/lib/env";

export const PAIRING_TTL_MS = 10 * 60 * 1000;
export const DEVICE_TOKEN_PREFIX = "mgn_";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newPairingCode(): string {
  const bytes = randomBytes(8);
  let raw = "";
  for (const byte of bytes) {
    raw += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export function normalizePairingCode(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function hashSecret(value: string): string {
  return createHash("sha256").update(`${sessionSecret()}.${value}`).digest("hex");
}

export function hashPairingCode(code: string): string {
  return hashSecret(`pair.${normalizePairingCode(code)}`);
}

export function newDeviceToken(): string {
  return `${DEVICE_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
}

export function hashDeviceToken(token: string): string {
  return hashSecret(`device.${token}`);
}

export function pairingExpiry(now = new Date(), ttlMs = PAIRING_TTL_MS): Date {
  return new Date(now.getTime() + ttlMs);
}

export function pairingIsExpired(expiresAt: Date, now = new Date()): boolean {
  return expiresAt.getTime() <= now.getTime();
}

export function readBearerToken(header: string | null): string | null {
  if (!header) return null;
  const match = header.match(/^Bearer\s+(\S+)/i);
  return match?.[1] ?? null;
}
