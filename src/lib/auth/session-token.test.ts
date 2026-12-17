import { describe, expect, it } from "vitest";
import {
  nextSessionExpiry,
  sessionIsExpired,
  sessionNeedsSlide,
} from "@/lib/auth/session-token";
import { hashSessionToken } from "@/lib/auth/session-token";

describe("session lifetime", () => {
  it("expires at the stored instant and slides only after an hour", () => {
    const now = new Date("2026-12-17T12:00:00Z");
    expect(sessionIsExpired(new Date("2026-12-17T11:59:00Z"), now)).toBe(true);
    expect(sessionIsExpired(new Date("2026-12-17T12:05:00Z"), now)).toBe(false);
    expect(sessionNeedsSlide(new Date(now.getTime() - 59 * 60 * 1000), now)).toBe(false);
    expect(sessionNeedsSlide(new Date(now.getTime() - 60 * 60 * 1000), now)).toBe(true);
    expect(nextSessionExpiry(now).getTime() - now.getTime()).toBe(
      30 * 24 * 60 * 60 * 1000,
    );
  });

  it("hashes the token with the session secret and never returns the token", () => {
    process.env.SESSION_SECRET = "test-secret-value-123";
    const first = hashSessionToken("abc");
    const second = hashSessionToken("abd");
    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(first).not.toBe(second);
    expect(first).not.toContain("abc");
  });
});
