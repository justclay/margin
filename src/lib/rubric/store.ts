import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { assignments, criteria, grades, rubrics } from "@/lib/db/schema";
import type { CriterionDraft, LevelDescription } from "@/lib/rubric/types";
import { validateRubricPayload } from "@/lib/rubric/schema";
import { removeUpload } from "@/lib/storage";

export type RubricRecord = {
  id: string;
  name: string;
  source: string;
  scale: string;
  status: string;
  isLocked: boolean;
  fileKey: string | null;
  fileName: string | null;
  pendingAssignmentTitle: string | null;
  criteria: CriterionDraft[];
};

function toLevels(value: unknown): LevelDescription[] {
  if (!Array.isArray(value)) return [];
  return value.map((level) => {
    const row = (level ?? {}) as Partial<LevelDescription>;
    return {
      label: typeof row.label === "string" ? row.label : "",
      points: Number(row.points ?? 0),
      description: typeof row.description === "string" ? row.description : "",
    };
  });
}

function mapRubric(
  row: typeof rubrics.$inferSelect,
  lines: (typeof criteria.$inferSelect)[],
): RubricRecord {
  return {
    id: row.id,
    name: row.name,
    source: row.source,
    scale: row.scale,
    status: row.status,
    isLocked: row.isLocked,
    fileKey: row.fileKey,
    fileName: row.fileName,
    pendingAssignmentTitle: row.pendingAssignmentTitle,
    criteria: [...lines]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((line) => ({
        id: line.id,
        name: line.name,
        points: Number(line.points),
        weight: line.weight == null ? null : Number(line.weight),
        levels: toLevels(line.levelDescriptions),
      })),
  };
}

export async function listRubrics(): Promise<RubricRecord[]> {
  const db = getDb();
  const rows = await db.select().from(rubrics).orderBy(desc(rubrics.createdAt));
  if (rows.length === 0) return [];
  const lines = await db
    .select()
    .from(criteria)
    .where(
      inArray(
        criteria.rubricId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(criteria.sortOrder));
  const byRubric = new Map<string, (typeof criteria.$inferSelect)[]>();
  for (const line of lines) {
    const list = byRubric.get(line.rubricId) ?? [];
    list.push(line);
    byRubric.set(line.rubricId, list);
  }
  return rows.map((row) => mapRubric(row, byRubric.get(row.id) ?? []));
}

export async function getRubric(id: string): Promise<RubricRecord | null> {
  const db = getDb();
  const rows = await db.select().from(rubrics).where(eq(rubrics.id, id)).limit(1);
  const row = rows[0];
  if (!row) return null;
  const lines = await db.select().from(criteria).where(eq(criteria.rubricId, id));
  return mapRubric(row, lines);
}

async function writeCriteria(rubricId: string, drafts: CriterionDraft[]) {
  const db = getDb();
  const existing = await db
    .select()
    .from(criteria)
    .where(eq(criteria.rubricId, rubricId));
  const existingIds = new Set(existing.map((line) => line.id));
  const kept = new Set(
    drafts
      .filter((draft) => draft.id && existingIds.has(draft.id))
      .map((draft) => draft.id as string),
  );
  const removed = existing.filter((line) => !kept.has(line.id)).map((line) => line.id);
  if (removed.length > 0) {
    const marks = await db
      .select({ id: grades.id })
      .from(grades)
      .where(inArray(grades.criterionId, removed))
      .limit(1);
    if (marks.length > 0) {
      return {
        ok: false as const,
        error:
          "A line that already has marks has to stay. You can still change its wording.",
      };
    }
  }

  await db.transaction(async (tx) => {
    if (removed.length > 0) {
      await tx.delete(criteria).where(inArray(criteria.id, removed));
    }
    for (let index = 0; index < drafts.length; index += 1) {
      const draft = drafts[index];
      if (!draft) continue;
      const values = {
        name: draft.name,
        points: draft.points,
        levelDescriptions: draft.levels,
        weight: draft.weight,
        sortOrder: index,
      };
      if (draft.id && existingIds.has(draft.id)) {
        await tx
          .update(criteria)
          .set(values)
          .where(and(eq(criteria.id, draft.id), eq(criteria.rubricId, rubricId)));
      } else {
        await tx.insert(criteria).values({ ...values, rubricId });
      }
    }
  });
  return { ok: true as const };
}

export async function createRubric(input: {
  name: string;
  criteria: CriterionDraft[];
  userId: string;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const validated = validateRubricPayload(input);
  if (!validated.ok) return validated;
  const db = getDb();
  const id = randomUUID();
  await db.insert(rubrics).values({
    id,
    name: validated.name,
    source: "own",
    scale: "points",
    status: "ready",
    isLocked: false,
    createdBy: input.userId,
  });
  const written = await writeCriteria(id, validated.criteria);
  if (!written.ok) return written;
  return { ok: true, id };
}

export async function updateRubric(input: {
  id: string;
  name: string;
  criteria: CriterionDraft[];
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const current = await getRubric(input.id);
  if (!current) return { ok: false, error: "That rubric is not on the shelf." };
  if (current.isLocked) {
    return {
      ok: false,
      error:
        "The starter rubric stays as it was written. Duplicate it to make a copy you can change.",
    };
  }
  const validated = validateRubricPayload(input);
  if (!validated.ok) return validated;
  const written = await writeCriteria(current.id, validated.criteria);
  if (!written.ok) return written;
  await getDb()
    .update(rubrics)
    .set({ name: validated.name, updatedAt: new Date() })
    .where(eq(rubrics.id, current.id));
  return { ok: true };
}

export async function createDraftRubric(input: {
  name: string;
  criteria: CriterionDraft[];
  userId: string;
  fileKey: string;
  fileName: string;
  fileMime: string;
  assignmentTitle: string;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const validated = validateRubricPayload({ name: input.name, criteria: input.criteria });
  if (!validated.ok) return validated;
  const db = getDb();
  const id = randomUUID();
  await db.insert(rubrics).values({
    id,
    name: validated.name,
    source: "own",
    scale: "points",
    status: "draft",
    isLocked: false,
    fileKey: input.fileKey,
    fileName: input.fileName,
    fileMime: input.fileMime,
    pendingAssignmentTitle: input.assignmentTitle || null,
    createdBy: input.userId,
  });
  const written = await writeCriteria(id, validated.criteria);
  if (!written.ok) return written;
  return { ok: true, id };
}

export async function confirmRubric(input: {
  id: string;
  name: string;
  criteria: CriterionDraft[];
  assignmentTitle: string;
  stackId?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const current = await getRubric(input.id);
  if (!current || current.status !== "draft") {
    return { ok: false, error: "That reading is no longer waiting." };
  }
  const validated = validateRubricPayload(input);
  if (!validated.ok) return validated;
  const written = await writeCriteria(current.id, validated.criteria);
  if (!written.ok) return written;
  const db = getDb();
  await db
    .update(rubrics)
    .set({
      name: validated.name,
      status: "ready",
      pendingAssignmentTitle: null,
      updatedAt: new Date(),
    })
    .where(eq(rubrics.id, current.id));
  if (input.stackId) {
    const [stack] = await db
      .select({ id: assignments.id })
      .from(assignments)
      .where(eq(assignments.id, input.stackId))
      .limit(1);
    if (!stack) return { ok: false, error: "That stack is no longer on the desk." };
    await db
      .update(assignments)
      .set({ uploadedRubricId: current.id, updatedAt: new Date() })
      .where(eq(assignments.id, input.stackId));
    return { ok: true };
  }
  const title = input.assignmentTitle.trim();
  if (title) {
    await db.insert(assignments).values({
      title,
      uploadedRubricId: current.id,
      postingPolicy: "hold",
    });
  }
  return { ok: true };
}

export async function duplicateRubric(
  id: string,
  userId: string,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const current = await getRubric(id);
  if (!current || current.status !== "ready")
    return { ok: false, error: "That rubric can’t be duplicated." };
  return createRubric({
    name: `${current.name} (copy)`,
    userId,
    criteria: current.criteria.map((criterion) => ({
      name: criterion.name,
      points: criterion.points,
      weight: criterion.weight,
      levels: criterion.levels,
    })),
  });
}

export async function deleteRubric(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const current = await getRubric(id);
  if (!current) return { ok: false, error: "That rubric is already gone." };
  if (current.isLocked || current.source === "starter") {
    return {
      ok: false,
      error:
        "The starter rubric stays on the shelf. Duplicate it if you want a copy you can change.",
    };
  }
  const lineIds = current.criteria
    .map((criterion) => criterion.id)
    .filter((value): value is string => Boolean(value));
  if (lineIds.length > 0) {
    const marks = await getDb()
      .select({ id: grades.id })
      .from(grades)
      .where(inArray(grades.criterionId, lineIds))
      .limit(1);
    if (marks.length > 0) {
      return { ok: false, error: "This rubric already has marks, so it stays." };
    }
  }
  await getDb().delete(rubrics).where(eq(rubrics.id, id));
  if (current.fileKey) await removeUpload(current.fileKey);
  return { ok: true };
}
