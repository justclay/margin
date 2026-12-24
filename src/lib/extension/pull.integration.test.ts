import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/lib/db";
import {
  assignments,
  classes,
  criteria,
  grades,
  rubrics,
  submissions,
  users,
} from "@/lib/db/schema";
import { databaseUrl } from "@/lib/env";
import { pullCanvasStack } from "@/lib/extension/pull";
import { pullRequestSchema } from "@/lib/extension/schema";
import { signOffEssay } from "@/lib/stack/store";
import { ensureSettings } from "@/lib/settings";

const ready = Boolean(databaseUrl());

describe.skipIf(!ready)("Canvas pull and catch up", () => {
  const userId = randomUUID();
  const domain = `sandbox-${userId.slice(0, 8)}.example`;
  let stackId = "";

  afterAll(async () => {
    if (!ready) return;
    const db = getDb();
    if (stackId) {
      const essays = await db
        .select({ id: submissions.id })
        .from(submissions)
        .where(eq(submissions.assignmentId, stackId));
      for (const essay of essays) {
        await db.delete(grades).where(eq(grades.submissionId, essay.id));
      }
      await db.delete(submissions).where(eq(submissions.assignmentId, stackId));
      const [stack] = await db
        .select()
        .from(assignments)
        .where(eq(assignments.id, stackId))
        .limit(1);
      await db.delete(assignments).where(eq(assignments.id, stackId));
      if (stack?.canvasRubricId) {
        await db.delete(criteria).where(eq(criteria.rubricId, stack.canvasRubricId));
        await db.delete(rubrics).where(eq(rubrics.id, stack.canvasRubricId));
      }
      if (stack?.classId) await db.delete(classes).where(eq(classes.id, stack.classId));
    }
    await db.delete(users).where(eq(users.id, userId));
    await closeDb();
  });

  it("imports a Canvas stack, flags gaps, and catches up without touching sign off", async () => {
    process.env.SESSION_SECRET =
      process.env.SESSION_SECRET || "integration-session-secret";
    await getDb()
      .insert(users)
      .values({
        id: userId,
        email: `${userId}@example.com`,
        passwordHash: "not-a-login",
        name: "Pull Teacher",
        role: "teacher",
      });
    await ensureSettings();

    const first = await pullCanvasStack({
      userId,
      canvasDomains: [domain, "canyons.instructure.com"],
      origin: "http://localhost:3000",
      payload: pullRequestSchema.parse(
        payload({
          domain,
          submissions: [
            textSubmission(1, "Avery Cole", "The first bell is too early.", 1),
            {
              canvasUserId: 2,
              studentName: "Jordan Ellis",
              missing: true,
              workflowState: "unsubmitted",
            },
            {
              canvasUserId: 3,
              studentName: "Samir Patel",
              url: "https://docs.google.com/document/d/abc123/edit",
              submissionType: "online_url",
            },
          ],
        }),
      ),
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    stackId = first.result.stackId;
    expect(first.result.created).toBe(true);
    expect(first.result.counts.imported).toBe(3);
    expect(first.result.counts.flagged).toBe(2);
    expect(first.result.stackUrl).toContain(`/stacks/${stackId}`);

    const [stack] = await getDb()
      .select()
      .from(assignments)
      .where(eq(assignments.id, stackId))
      .limit(1);
    expect(stack?.canvasRubricId).toBeTruthy();
    const lines = await getDb()
      .select()
      .from(criteria)
      .where(eq(criteria.rubricId, stack!.canvasRubricId!));
    expect(lines.length).toBe(2);

    const essays = await getDb()
      .select()
      .from(submissions)
      .where(eq(submissions.assignmentId, stackId));
    const avery = essays.find((essay) => essay.canvasUserId === "1");
    const jordan = essays.find((essay) => essay.canvasUserId === "2");
    const samir = essays.find((essay) => essay.canvasUserId === "3");
    expect(avery?.essayText).toContain("first bell");
    expect(jordan?.pullFlag).toBe("missing_essay");
    expect(samir?.pullFlag).toBe("google_doc_link_only");

    await getDb()
      .insert(grades)
      .values(
        lines.map((line) => ({
          submissionId: avery!.id,
          criterionId: line.id,
          finalMark: line.points,
          evidenceQuotes: [],
        })),
      );
    const signed = await signOffEssay(avery!.id);
    expect(signed.ok).toBe(true);

    const catchUp = await pullCanvasStack({
      userId,
      canvasDomains: [domain],
      origin: "http://localhost:3000",
      payload: pullRequestSchema.parse(
        payload({
          domain,
          submissions: [
            textSubmission(1, "Avery Cole", "A rewritten essay after sign off.", 2),
            textSubmission(2, "Jordan Ellis", "Jordan finally turned this in.", 1),
            {
              canvasUserId: 3,
              studentName: "Samir Patel",
              url: "https://docs.google.com/document/d/abc123/edit",
              submissionType: "online_url",
            },
            textSubmission(4, "Riley Chen", "A new student joined the stack.", 1),
          ],
        }),
      ),
    });
    expect(catchUp.ok).toBe(true);
    if (!catchUp.ok) return;
    expect(catchUp.result.catchUp).toBe(true);
    expect(catchUp.result.counts.imported).toBe(1);
    expect(catchUp.result.counts.skippedSignedOff).toBe(1);

    const after = await getDb()
      .select()
      .from(submissions)
      .where(eq(submissions.assignmentId, stackId));
    const averyAfter = after.find((essay) => essay.canvasUserId === "1");
    const jordanAfter = after.find((essay) => essay.canvasUserId === "2");
    const riley = after.find((essay) => essay.canvasUserId === "4");
    expect(averyAfter?.essayText).toContain("first bell");
    expect(averyAfter?.status).toBe("signed_off");
    expect(averyAfter?.pullFlag).toBe("signed_off_resubmission");
    expect(jordanAfter?.essayText).toContain("finally turned");
    expect(jordanAfter?.pullFlag).toBeNull();
    expect(riley?.essayText).toContain("new student");
  });
});

function payload(input: { domain: string; submissions: Record<string, unknown>[] }) {
  return {
    canvasDomain: input.domain,
    course: { id: 101, name: "Language Arts 11 — Sandbox" },
    assignment: {
      id: 202,
      title: "Later start time",
      description: "<p>Should our school move the first bell later?</p>",
      pointsPossible: 20,
    },
    rubric: {
      id: 303,
      title: "Later start time",
      data: [
        {
          id: "claim",
          description: "Claim",
          points: 8,
          ratings: [{ description: "Clear", points: 8 }],
        },
        {
          id: "evidence",
          description: "Evidence",
          points: 12,
          ratings: [{ description: "Enough", points: 12 }],
        },
      ],
    },
    submissions: input.submissions,
  };
}

function textSubmission(userId: number, name: string, body: string, attempt: number) {
  return {
    canvasUserId: userId,
    canvasSubmissionId: 1000 + userId,
    studentName: name,
    submissionType: "online_text_entry",
    attempt,
    submittedAt: `2026-12-2${attempt}T18:00:00Z`,
    body: `<p>${body}</p>`,
  };
}
