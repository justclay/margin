import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { criteria, rubrics } from "@/lib/db/schema";
import { STARTER_CRITERIA, STARTER_RUBRIC_NAME } from "@/lib/rubric/starter";

export async function ensureStarterRubric(): Promise<string> {
  const db = getDb();
  const existing = await db
    .select()
    .from(rubrics)
    .where(eq(rubrics.source, "starter"))
    .limit(1);
  if (existing[0]) {
    const lines = await db
      .select({ id: criteria.id })
      .from(criteria)
      .where(eq(criteria.rubricId, existing[0].id));
    if (lines.length === 0) await insertStarterCriteria(existing[0].id);
    return existing[0].id;
  }

  const id = randomUUID();
  await db.insert(rubrics).values({
    id,
    name: STARTER_RUBRIC_NAME,
    source: "starter",
    scale: "points",
    status: "ready",
    isLocked: true,
  });
  await insertStarterCriteria(id);
  return id;
}

async function insertStarterCriteria(rubricId: string) {
  const db = getDb();
  await db.insert(criteria).values(
    STARTER_CRITERIA.map((criterion, index) => ({
      rubricId,
      name: criterion.name,
      points: criterion.points,
      levelDescriptions: criterion.levels,
      weight: criterion.weight,
      sortOrder: index,
    })),
  );
}
