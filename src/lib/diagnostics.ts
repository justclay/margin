import { and, count, desc, eq, sql, sum } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { aiRuns, loginAttempts, users } from "@/lib/db/schema";
import { r2Configured, sessionSecretReady, turnstileStatus } from "@/lib/env";
import { storageLabel } from "@/lib/storage";
import { ensureSettings } from "@/lib/settings";

export async function diagnosticsSnapshot() {
  const db = getDb();
  const desk = await ensureSettings();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const sinceSql = sql`${since.toISOString()}::timestamptz`;
  const daySql = sql`${dayAgo.toISOString()}::timestamptz`;
  const [costRow] = await db
    .select({ total: sum(aiRuns.cost) })
    .from(aiRuns)
    .where(sql`${aiRuns.createdAt} >= ${sinceSql}`);
  const [failRow] = await db
    .select({ total: count() })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.succeeded, false),
        sql`${loginAttempts.createdAt} >= ${daySql}`,
      ),
    );
  const people = await db.select({ role: users.role }).from(users);
  const runs = await db.select().from(aiRuns).orderBy(desc(aiRuns.createdAt)).limit(8);
  const attempts = await db
    .select()
    .from(loginAttempts)
    .orderBy(desc(loginAttempts.createdAt))
    .limit(8);

  const spent = Number(costRow?.total ?? 0);
  const alert = desk.spendingAlertUsd;
  return {
    desk,
    storage: storageLabel(),
    r2: r2Configured(),
    turnstile: turnstileStatus(),
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
    sessionSecret: sessionSecretReady(),
    node: process.version,
    environment: process.env.NODE_ENV ?? "development",
    teachers: people.filter((person) => person.role === "teacher").length,
    developers: people.filter((person) => person.role === "developer").length,
    spent30Days: spent,
    alertExceeded: alert != null && spent >= alert,
    failedLoginsDay: Number(failRow?.total ?? 0),
    runs,
    attempts,
  };
}
