import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/lib/db";
import { deviceTokens, extensionPairingCodes, users } from "@/lib/db/schema";
import { databaseUrl } from "@/lib/env";
import {
  authenticateDeviceToken,
  exchangePairingCode,
  issuePairingCode,
  listPairedDevices,
  revokeDevice,
} from "@/lib/extension/pairing";
import { hashPairingCode } from "@/lib/extension/tokens";
import { ensureSettings } from "@/lib/settings";

const ready = Boolean(databaseUrl());

describe.skipIf(!ready)("extension pairing", () => {
  const userId = randomUUID();

  afterAll(async () => {
    if (!ready) return;
    const db = getDb();
    await db.delete(deviceTokens).where(eq(deviceTokens.userId, userId));
    await db
      .delete(extensionPairingCodes)
      .where(eq(extensionPairingCodes.userId, userId));
    await db.delete(users).where(eq(users.id, userId));
    await closeDb();
  });

  it("issues a one-time code, pairs a device, and revokes it", async () => {
    process.env.SESSION_SECRET =
      process.env.SESSION_SECRET || "integration-session-secret";
    await getDb()
      .insert(users)
      .values({
        id: userId,
        email: `${userId}@example.com`,
        passwordHash: "not-a-login",
        name: "Pair Teacher",
        role: "teacher",
      });
    await ensureSettings();

    const issued = await issuePairingCode({ userId, label: "Chromebook" });
    expect(issued.code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);

    const paired = await exchangePairingCode({
      code: issued.code,
      label: "Chromebook",
    });
    expect(paired.ok).toBe(true);
    if (!paired.ok) return;
    expect(paired.user.email).toBe(`${userId}@example.com`);
    expect(paired.canvasDomains).toContain("canyons.instructure.com");
    expect(paired.token.startsWith("mgn_")).toBe(true);

    const reused = await exchangePairingCode({
      code: issued.code,
      label: "Chromebook",
    });
    expect(reused.ok).toBe(false);

    const identity = await authenticateDeviceToken(paired.token);
    expect(identity?.user.id).toBe(userId);
    const devices = await listPairedDevices(userId);
    expect(devices).toHaveLength(1);
    expect(devices[0]?.label).toBe("Chromebook");
    expect(devices[0]?.lastUsedAt).toBeInstanceOf(Date);

    const revoked = await revokeDevice({ userId, deviceId: devices[0]!.id });
    expect(revoked).toBe(true);
    expect(await authenticateDeviceToken(paired.token)).toBeNull();
    expect(await listPairedDevices(userId)).toHaveLength(0);
  });

  it("rejects an expired pairing code", async () => {
    process.env.SESSION_SECRET =
      process.env.SESSION_SECRET || "integration-session-secret";
    const issued = await issuePairingCode({ userId, label: "Old laptop" });
    await getDb()
      .update(extensionPairingCodes)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(extensionPairingCodes.codeHash, hashPairingCode(issued.code)));
    const expired = await exchangePairingCode({
      code: issued.code,
      label: "Old laptop",
    });
    expect(expired.ok).toBe(false);
    if (!expired.ok) expect(expired.error).toMatch(/expired/i);
  });
});
