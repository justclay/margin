import { describe, expect, it } from "vitest";
import {
  hashDeviceToken,
  hashPairingCode,
  newDeviceToken,
  newPairingCode,
  normalizePairingCode,
  pairingExpiry,
  pairingIsExpired,
  readBearerToken,
} from "@/lib/extension/tokens";

describe("pairing codes and device tokens", () => {
  it("makes a short readable code and hashes it without storing the code", () => {
    process.env.SESSION_SECRET = "test-secret-value-123";
    const code = newPairingCode();
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(normalizePairingCode(" abcd-efgh ")).toBe("ABCDEFGH");
    const hashed = hashPairingCode(code);
    expect(hashed).toMatch(/^[a-f0-9]{64}$/);
    expect(hashed).toBe(hashPairingCode(code.toLowerCase()));
    expect(hashed).not.toContain(normalizePairingCode(code));
  });

  it("expires a pairing code at the stored instant", () => {
    const now = new Date("2026-12-24T12:00:00Z");
    const expires = pairingExpiry(now, 10 * 60 * 1000);
    expect(expires.toISOString()).toBe("2026-12-24T12:10:00.000Z");
    expect(pairingIsExpired(expires, new Date("2026-12-24T12:10:00Z"))).toBe(true);
    expect(pairingIsExpired(expires, new Date("2026-12-24T12:09:59Z"))).toBe(false);
  });

  it("reads a bearer token and hashes a device token", () => {
    process.env.SESSION_SECRET = "test-secret-value-123";
    const token = newDeviceToken();
    expect(token.startsWith("mgn_")).toBe(true);
    expect(readBearerToken(`Bearer ${token}`)).toBe(token);
    expect(readBearerToken("Basic nope")).toBeNull();
    expect(hashDeviceToken(token)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashDeviceToken(token)).not.toBe(hashDeviceToken(`${token}x`));
  });
});
