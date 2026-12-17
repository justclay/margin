import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { promisify } from "node:util";
import { asc, eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { login } from "@/lib/auth/login";
import { closeDb, getDb } from "@/lib/db";
import { ensureStarterRubric } from "@/lib/db/bootstrap";
import { criteria, loginAttempts, rubrics, settings } from "@/lib/db/schema";
import { databaseUrl } from "@/lib/env";
import { STARTER_CRITERIA, STARTER_RUBRIC_NAME } from "@/lib/rubric/starter";
import { SETTINGS_ID } from "@/lib/settings";

const execFileAsync = promisify(execFile);
const repoRoot = path.resolve(import.meta.dirname, "../../..");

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
    expect(rows[0]?.name).toBe(STARTER_RUBRIC_NAME);
    expect(rows[0]?.createdAt).toBeInstanceOf(Date);
    const lines = await getDb()
      .select()
      .from(criteria)
      .where(eq(criteria.rubricId, first))
      .orderBy(asc(criteria.sortOrder));
    expect(lines).toHaveLength(STARTER_CRITERIA.length);
    expect(lines[0]?.sortOrder).toBe(0);
    expect(lines[0]?.points).toBe(STARTER_CRITERIA[0]?.points);
    expect(Array.isArray(lines[0]?.levelDescriptions)).toBe(true);
    expect(lines[0]?.levelDescriptions[0]?.label).toBe(
      STARTER_CRITERIA[0]?.levels[0]?.label,
    );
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
    const attempts = await getDb()
      .select({ createdAt: loginAttempts.createdAt })
      .from(loginAttempts)
      .where(eq(loginAttempts.email, email));
    expect(attempts.length).toBeGreaterThan(0);
    const newest = Math.max(...attempts.map((attempt) => attempt.createdAt.getTime()));
    expect(Math.abs(newest - Date.now())).toBeLessThan(60_000);
  });

  it("migrates and seeds twice without error", async () => {
    await closeDb();
    async function run(script: "db:migrate" | "db:seed") {
      await execFileAsync("pnpm", [script], {
        cwd: repoRoot,
        env: process.env,
      });
    }
    await run("db:migrate");
    await run("db:seed");
    await run("db:migrate");
    await run("db:seed");

    await getDb().execute(sql`select 1`);
    const rows = await getDb()
      .select()
      .from(rubrics)
      .where(eq(rubrics.source, "starter"));
    expect(rows).toHaveLength(1);
    const desk = await getDb()
      .select()
      .from(settings)
      .where(eq(settings.id, SETTINGS_ID));
    expect(desk).toHaveLength(1);
    expect(desk[0]?.nameVeil).toBe(true);
  }, 120_000);
});
