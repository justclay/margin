import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { allowedCanvasDomains } from "@/lib/canvas/domains";
import { getDb } from "@/lib/db";
import { deviceTokens, extensionPairingCodes, users } from "@/lib/db/schema";
import {
  hashDeviceToken,
  hashPairingCode,
  newDeviceToken,
  newPairingCode,
  pairingExpiry,
  pairingIsExpired,
} from "@/lib/extension/tokens";
import { ensureSettings } from "@/lib/settings";

export type PairedDevice = {
  id: string;
  label: string;
  createdAt: Date;
  lastUsedAt: Date | null;
};

export type ExtensionIdentity = {
  tokenId: string;
  user: { id: string; email: string; name: string; role: string };
  canvasDomains: string[];
};

export async function listPairedDevices(userId: string): Promise<PairedDevice[]> {
  const rows = await getDb()
    .select()
    .from(deviceTokens)
    .where(and(eq(deviceTokens.userId, userId), isNull(deviceTokens.revokedAt)))
    .orderBy(desc(deviceTokens.createdAt));
  return rows.map((row) => ({
    id: row.id,
    label: row.label,
    createdAt: row.createdAt,
    lastUsedAt: row.lastUsedAt,
  }));
}

export async function issuePairingCode(input: {
  userId: string;
  label: string;
}): Promise<{ code: string; expiresAt: Date; label: string }> {
  const label = cleanLabel(input.label);
  const code = newPairingCode();
  const expiresAt = pairingExpiry();
  await getDb()
    .insert(extensionPairingCodes)
    .values({
      id: randomUUID(),
      userId: input.userId,
      codeHash: hashPairingCode(code),
      label,
      expiresAt,
    });
  return { code, expiresAt, label };
}

export async function exchangePairingCode(input: {
  code: string;
  label: string;
}): Promise<
  | {
      ok: true;
      token: string;
      user: ExtensionIdentity["user"];
      canvasDomains: string[];
    }
  | { ok: false; error: string; status: number }
> {
  const code = input.code.trim();
  if (!code) {
    return { ok: false, error: "Enter the pairing code from Settings.", status: 400 };
  }
  const db = getDb();
  const [row] = await db
    .select()
    .from(extensionPairingCodes)
    .where(eq(extensionPairingCodes.codeHash, hashPairingCode(code)))
    .limit(1);
  if (!row) {
    return { ok: false, error: "That pairing code is not valid.", status: 401 };
  }
  if (row.usedAt) {
    return { ok: false, error: "That pairing code was already used.", status: 401 };
  }
  if (pairingIsExpired(row.expiresAt)) {
    return {
      ok: false,
      error: "That pairing code has expired. Make a new one in Settings.",
      status: 401,
    };
  }

  const now = new Date();
  await db
    .update(extensionPairingCodes)
    .set({ usedAt: now })
    .where(eq(extensionPairingCodes.id, row.id));

  const [user] = await db.select().from(users).where(eq(users.id, row.userId)).limit(1);
  if (!user || (user.role !== "teacher" && user.role !== "developer")) {
    return { ok: false, error: "That account cannot pair an extension.", status: 403 };
  }

  const token = newDeviceToken();
  const label = cleanLabel(input.label || row.label);
  await db.insert(deviceTokens).values({
    id: randomUUID(),
    userId: user.id,
    tokenHash: hashDeviceToken(token),
    label,
    approvedAt: now,
    lastUsedAt: now,
  });

  const settings = await ensureSettings();
  return {
    ok: true,
    token,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
    canvasDomains: allowedCanvasDomains(settings),
  };
}

export async function authenticateDeviceToken(
  token: string | null,
): Promise<ExtensionIdentity | null> {
  if (!token) return null;
  const db = getDb();
  const [row] = await db
    .select({
      tokenId: deviceTokens.id,
      revokedAt: deviceTokens.revokedAt,
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
    })
    .from(deviceTokens)
    .innerJoin(users, eq(deviceTokens.userId, users.id))
    .where(eq(deviceTokens.tokenHash, hashDeviceToken(token)))
    .limit(1);
  if (!row || row.revokedAt) return null;
  if (row.role !== "teacher" && row.role !== "developer") return null;
  await db
    .update(deviceTokens)
    .set({ lastUsedAt: new Date() })
    .where(eq(deviceTokens.id, row.tokenId));
  const settings = await ensureSettings();
  return {
    tokenId: row.tokenId,
    user: { id: row.id, email: row.email, name: row.name, role: row.role },
    canvasDomains: allowedCanvasDomains(settings),
  };
}

export async function revokeDevice(input: {
  userId: string;
  deviceId: string;
}): Promise<boolean> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(deviceTokens)
    .where(
      and(eq(deviceTokens.id, input.deviceId), eq(deviceTokens.userId, input.userId)),
    )
    .limit(1);
  if (!row || row.revokedAt) return false;
  await db
    .update(deviceTokens)
    .set({ revokedAt: new Date() })
    .where(eq(deviceTokens.id, row.id));
  return true;
}

export async function revokeDeviceToken(token: string): Promise<boolean> {
  const identity = await authenticateDeviceToken(token);
  if (!identity) return false;
  await getDb()
    .update(deviceTokens)
    .set({ revokedAt: new Date() })
    .where(eq(deviceTokens.id, identity.tokenId));
  return true;
}

function cleanLabel(value: string): string {
  const label = value.trim().replace(/\s+/g, " ").slice(0, 200);
  return label || "Chrome";
}
