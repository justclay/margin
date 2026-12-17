import { cache } from "react";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, type ThemeName } from "@/lib/auth/constants";
import type { SessionUser } from "@/lib/auth/login";
import {
  hashSessionToken,
  nextSessionExpiry,
  sessionIsExpired,
  sessionNeedsSlide,
} from "@/lib/auth/session-token";
import { getDb } from "@/lib/db";
import { sessions, users } from "@/lib/db/schema";

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const db = getDb();
  const rows = await db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      lastSeenAt: sessions.lastSeenAt,
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      theme: users.theme,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.tokenHash, hashSessionToken(token)))
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  const now = new Date();
  if (sessionIsExpired(row.expiresAt, now)) {
    await db.delete(sessions).where(eq(sessions.id, row.sessionId));
    return null;
  }
  if (sessionNeedsSlide(row.lastSeenAt, now)) {
    await db
      .update(sessions)
      .set({ lastSeenAt: now, expiresAt: nextSessionExpiry(now) })
      .where(eq(sessions.id, row.sessionId));
  }
  if (row.role !== "teacher" && row.role !== "developer") return null;
  const theme: ThemeName | null =
    row.theme === "day" || row.theme === "lamplight" ? row.theme : null;
  return { id: row.id, email: row.email, name: row.name, role: row.role, theme };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/api/auth/sign-out");
  return user;
}
