import { and, eq, gte, or } from "drizzle-orm";
import { dummyPasswordHash, verifyPassword } from "@/lib/auth/password";
import {
  assessLockout,
  lockoutMessage,
  type LoginAttemptRecord,
} from "@/lib/auth/lockout";
import { LOCKOUT_WINDOW_MS } from "@/lib/auth/constants";
import {
  hashSessionToken,
  newSessionToken,
  nextSessionExpiry,
} from "@/lib/auth/session-token";
import { getDb } from "@/lib/db";
import { loginAttempts, sessions, users } from "@/lib/db/schema";
import type { ThemeName } from "@/lib/auth/constants";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: "teacher" | "developer";
  theme: ThemeName | null;
};

export type LoginResult =
  { ok: true; token: string; user: SessionUser } | { ok: false; message: string };

function asRole(value: string): SessionUser["role"] | null {
  if (value === "teacher" || value === "developer") return value;
  return null;
}

export async function login(input: {
  email: string;
  password: string;
  ip: string;
  userAgent: string;
  now?: Date;
}): Promise<LoginResult> {
  const email = input.email.trim().toLowerCase();
  const now = input.now ?? new Date();
  const db = getDb();
  const since = new Date(now.getTime() - LOCKOUT_WINDOW_MS);
  const recent = await db
    .select({
      email: loginAttempts.email,
      ip: loginAttempts.ip,
      succeeded: loginAttempts.succeeded,
      createdAt: loginAttempts.createdAt,
    })
    .from(loginAttempts)
    .where(
      and(
        gte(loginAttempts.createdAt, since),
        or(eq(loginAttempts.email, email), eq(loginAttempts.ip, input.ip)),
      ),
    );

  const decision = assessLockout(recent as LoginAttemptRecord[], email, input.ip, now);
  if (decision.locked) {
    return { ok: false, message: lockoutMessage(decision.minutes) };
  }

  if (!email || email.length > 320 || !input.password) {
    if (email && email.length <= 320) {
      await db.insert(loginAttempts).values({ email, ip: input.ip, succeeded: false });
    }
    return { ok: false, message: "That email and password don’t match." };
  }

  const found = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const user = found[0];
  const passwordOk = await verifyPassword(
    user?.passwordHash ?? (await dummyPasswordHash()),
    input.password,
  );
  const role = user ? asRole(user.role) : null;
  if (!user || !passwordOk || !role) {
    await db.insert(loginAttempts).values({ email, ip: input.ip, succeeded: false });
    return { ok: false, message: "That email and password don’t match." };
  }

  await db.insert(loginAttempts).values({ email, ip: input.ip, succeeded: true });
  const token = newSessionToken();
  await db.insert(sessions).values({
    userId: user.id,
    tokenHash: hashSessionToken(token),
    expiresAt: nextSessionExpiry(now),
    lastSeenAt: now,
    userAgent: input.userAgent.slice(0, 300),
    ip: input.ip,
  });

  return {
    ok: true,
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role,
      theme: user.theme === "day" || user.theme === "lamplight" ? user.theme : null,
    },
  };
}
