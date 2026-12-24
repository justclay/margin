import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/lib/db";
import { ensureStarterRubric } from "@/lib/db/bootstrap";
import { assignments, submissions, users } from "@/lib/db/schema";
import { databaseUrl } from "@/lib/env";
import { resumeEssayId } from "@/lib/review/pause";
import { createStack, deleteStack, getStack, pauseStack } from "@/lib/stack/store";

const ready = Boolean(databaseUrl());

describe.skipIf(!ready)("pause for tonight", () => {
  const userId = randomUUID();
  const created: string[] = [];

  afterAll(async () => {
    if (!ready) return;
    const db = getDb();
    for (const id of created) await deleteStack(id);
    await db.delete(users).where(eq(users.id, userId));
    await closeDb();
  });

  it("saves the teacher's spot and resumes that essay", async () => {
    await getDb()
      .insert(users)
      .values({
        id: userId,
        email: `${userId}@example.com`,
        passwordHash: "not-a-login",
        name: "Test Teacher",
        role: "teacher",
      });
    const rubricId = await ensureStarterRubric();
    const stackId = await createStack({
      title: `Pause test ${userId.slice(0, 8)}`,
      prompt: "Argue for quiet reading.",
      userId,
      voiceTone: "kind",
      voiceLength: "brief",
      nameVeil: true,
      shelfRubricId: rubricId,
    });
    created.push(stackId);
    const first = randomUUID();
    const second = randomUUID();
    await getDb()
      .insert(submissions)
      .values([
        {
          id: first,
          assignmentId: stackId,
          studentName: "Maya Lin",
          essayText: "Quiet reading should stay.",
          sourceType: "paste",
          intake: "paste",
          status: "graded",
          fairCopyState: "not_needed",
        },
        {
          id: second,
          assignmentId: stackId,
          studentName: "Devon Brooks",
          essayText: "A short assigned passage is enough.",
          sourceType: "paste",
          intake: "paste",
          status: "graded",
          fairCopyState: "not_needed",
        },
      ]);

    const saved = await pauseStack(stackId, second);
    expect(saved.ok).toBe(true);
    const stack = await getStack(stackId);
    expect(stack?.pausedSubmissionId).toBe(second);
    expect(stack?.pausedAt).toBeInstanceOf(Date);
    const essays = (stack?.essays ?? []).map((essay) => ({
      id: essay.id,
      studentName: essay.studentName,
      status: essay.status,
      secondLook: essay.secondLook,
    }));
    expect(resumeEssayId(essays, stack?.pausedSubmissionId)).toBe(second);
    const [row] = await getDb()
      .select({ pausedSubmissionId: assignments.pausedSubmissionId })
      .from(assignments)
      .where(eq(assignments.id, stackId));
    expect(row?.pausedSubmissionId).toBe(second);
  });
});
