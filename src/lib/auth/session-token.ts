import { createHash, randomBytes } from "node:crypto";
import { sessionSecret } from "@/lib/env";
import { SESSION_TTL_MS, SLIDE_AFTER_MS } from "@/lib/auth/constants";

export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(`${sessionSecret()}.${token}`).digest("hex");
}

export function sessionIsExpired(expiresAt: Date, now: Date): boolean {
  return expiresAt.getTime() <= now.getTime();
}

export function sessionNeedsSlide(
  lastSeenAt: Date,
  now: Date,
  slideAfterMs = SLIDE_AFTER_MS,
): boolean {
  return now.getTime() - lastSeenAt.getTime() >= slideAfterMs;
}

export function nextSessionExpiry(now: Date, ttlMs = SESSION_TTL_MS): Date {
  return new Date(now.getTime() + ttlMs);
}
