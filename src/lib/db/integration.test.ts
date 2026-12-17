import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { login } from "@/lib/auth/login";
import { closeDb, getDb } from "@/lib/db";
import { ensureStarterRubric } from "@/lib/db/bootstrap";
import { loginAttempts, rubrics } from "@/lib/db/schema";
import { databaseUrl } from "@/lib/env";

const ready = Boolean(databaseUrl());

describe.skipIf(!ready)("database", () => {
  const email = `lockout-${randomUUID()}@example.com`;
  const ip = `203.0.113.${randomUUID().charCodeAt(0) % 200}`;

  afterAll(async () => {
    if (!ready) return;
    const db = getDb();
    await db.delete(loginAttempts).where(eq(loginAttempts.email, email));
    await closeDb();
  });

  it("places the starter rubric once", async () => {
    const first = await ensureStarterRubric();
    const second = await ensureStarterRubric();
    expect(first).toBe(second);
    const rows = await getDb()
      .select()
      .from(rubrics)
      .where(eq(rubrics.source, "starter"));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.isLocked).toBe(true);
  });

  it("locks an email after repeated bad passwords", async () => {
    process.env.SESSION_SECRET =
      process.env.SESSION_SECRET || "integration-session-secret";
    for (let count = 0; count < 5; count += 1) {
      const result = await login({
        email,
        password: "not-the-password",
        ip,
        userAgent: "vitest",
      });
      expect(result.ok).toBe(false);
    }
    const locked = await login({
      email,
      password: "not-the-password",
      ip,
      userAgent: "vitest",
    });
    expect(locked.ok).toBe(false);
    if (!locked.ok) expect(locked.message).toMatch(/Too many tries/);
  });
});
