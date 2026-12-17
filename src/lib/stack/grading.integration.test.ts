import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { recordAiRuns } from "@/lib/ai/record";
import type { AiClient } from "@/lib/ai/types";
import { gradeStackBatch } from "@/lib/grading/run";
import { addPastedEssay } from "@/lib/stack/intake";
import { closeDb, getDb } from "@/lib/db";
import { ensureStarterRubric } from "@/lib/db/bootstrap";
import {
  aiRuns,
  assignments,
  criteria,
  grades,
  submissions,
  users,
} from "@/lib/db/schema";
import { databaseUrl } from "@/lib/env";
import { sumFinalMarks } from "@/lib/marks/sum";
import { ensureSettings } from "@/lib/settings";
import { SAMPLE_STACK_TITLE } from "@/lib/stack/sample";
import {
  approveFairCopy,
  countReady,
  createStack,
  deleteStack,
  getReview,
  getSubmission,
  loadSampleStack,
  persistFirstPass,
  saveTranscript,
  signOffEssay,
  submissionCosts,
} from "@/lib/stack/store";

const ready = Boolean(databaseUrl());

describe.skipIf(!ready)("grading persistence", () => {
  const userId = randomUUID();
  const created: string[] = [];

  afterAll(async () => {
    if (!ready) return;
    const db = getDb();
    for (const id of created) {
      await db.delete(aiRuns).where(eq(aiRuns.assignmentId, id));
      await deleteStack(id);
    }
    await db.delete(users).where(eq(users.id, userId));
    await closeDb();
  });

  it("keeps seed from inserting the sample stack", async () => {
    const before = await getDb()
      .select({ id: assignments.id })
      .from(assignments)
      .where(eq(assignments.title, SAMPLE_STACK_TITLE));
    await ensureStarterRubric();
    await ensureSettings();
    const after = await getDb()
      .select({ id: assignments.id })
      .from(assignments)
      .where(eq(assignments.title, SAMPLE_STACK_TITLE));
    expect(after.map((row) => row.id).sort()).toEqual(before.map((row) => row.id).sort());
  });

  it("stores a fair copy, sums marks, signs off, and prices the stack", async () => {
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
      title: `Week 2 test ${userId.slice(0, 8)}`,
      prompt: "Argue for or against quiet reading.",
      userId,
      voiceTone: "kind",
      voiceLength: "brief",
      nameVeil: true,
      shelfRubricId: rubricId,
    });
    created.push(stackId);

    const lines = await getDb()
      .select()
      .from(criteria)
      .where(eq(criteria.rubricId, rubricId));
    const submissionId = randomUUID();
    await getDb()
      .insert(submissions)
      .values({
        id: submissionId,
        assignmentId: stackId,
        studentName: "Maya Lin",
        essayText: null,
        sourceType: "image",
        intake: "image",
        status: "needs_fair_copy",
        fairCopyState: "needed",
        fileKey: `essays/${submissionId}/scan.jpg`,
        fileName: "scan.jpg",
        fileMime: "image/jpeg",
      });

    await saveTranscript(
      submissionId,
      "The quiet room is the point of the library. Students need a page they can answer for. [illegible]",
      0.66,
    );
    const drafted = await getSubmission(submissionId);
    expect(drafted?.fairCopy).toContain("[illegible]");
    expect(drafted?.essayText).toBeNull();
    expect(drafted?.status).toBe("fair_copy");

    const approved = await approveFairCopy(
      submissionId,
      "The quiet room is the point of the library. Students need a page they can answer for.",
    );
    expect(approved.ok).toBe(true);
    const readyEssay = await getSubmission(submissionId);
    expect(readyEssay?.essayText).toContain("quiet room");
    expect(readyEssay?.fairCopyState).toBe("approved");
    expect(readyEssay?.status).toBe("ready");
    expect(await countReady(stackId)).toBe(1);

    const quote = "The quiet room is the point of the library.";
    await persistFirstPass(submissionId, {
      marks: lines.map((line) => ({
        criterionId: line.id,
        points: Math.min(2, Number(line.points)),
        evidence: [quote],
        notes: [{ passage: quote, text: "The claim stays with the room." }],
      })),
      overall: "A short, clear argument.",
      confidence: 0.8,
      secondLook: false,
      secondLookReason: "",
    });

    const review = await getReview(stackId, submissionId);
    expect(review?.marks).toHaveLength(lines.length);
    const total = sumFinalMarks(
      (review?.marks ?? []).map((mark) => ({ finalMark: mark.finalMark })),
    );
    const expected = lines.reduce(
      (sum, line) => sum + Math.min(2, Number(line.points)),
      0,
    );
    expect(total).toBe(Math.round(expected * 100) / 100);
    expect(review?.notes[0]?.anchoredPassage).toBe(quote);
    expect(review?.essay.studentName).toBe("Maya Lin");
    expect(review?.essay.essayText).toContain("quiet room");

    const signed = await signOffEssay(submissionId);
    expect(signed.ok).toBe(true);
    const signedRow = await getSubmission(submissionId);
    expect(signedRow?.status).toBe("signed_off");
    expect(signedRow?.signedOffAt).toBeInstanceOf(Date);
    const signedMarks = await getDb()
      .select()
      .from(grades)
      .where(eq(grades.submissionId, submissionId));
    expect(signedMarks.every((mark) => mark.signedOff)).toBe(true);

    const pasted = await addPastedEssay({
      stackId,
      studentName: "Maya Lin",
      text: "Name: Maya Lin\n\nMaya Lin thinks the room should stay quiet.",
    });
    expect(pasted.ok).toBe(true);
    const sent: string[] = [];
    const client: AiClient = {
      async generate(request) {
        sent.push(JSON.stringify(request));
        return {
          text: JSON.stringify({
            criteria: lines.map((line) => ({
              criterionId: line.id,
              points: 1,
              evidence: ["[Student] thinks the room should stay quiet."],
              notes: [
                {
                  passage: "[Student] thinks the room should stay quiet.",
                  text: "[Student] keeps the claim on the room.",
                },
              ],
            })),
            overall: "[Student] has a clear claim.",
            confidence: 0.9,
            secondLook: false,
            secondLookReason: "",
          }),
          model: "test-model",
          tokensIn: 20,
          tokensOut: 20,
          cost: 0.001,
          durationMs: 5,
        };
      },
    };
    const progress = await gradeStackBatch({
      stackId,
      userId,
      client,
      sleep: async () => {},
    });
    expect(progress.graded).toBe(1);
    expect(sent.join("\n")).not.toMatch(/Maya/);
    expect(sent.join("\n")).not.toMatch(/\bLin\b/);
    expect(sent.join("\n")).toContain("[Student]");
    if (!pasted.ok) return;
    const veiledReview = await getReview(stackId, pasted.id);
    expect(veiledReview?.essay.studentName).toBe("Maya Lin");
    expect(veiledReview?.essay.overallNote).toContain("Maya Lin");
    expect(veiledReview?.essay.overallNote).not.toContain("[Student]");
    expect(veiledReview?.marks[0]?.evidenceQuotes).toContain(
      "Maya Lin thinks the room should stay quiet.",
    );

    await recordAiRuns(userId, [
      {
        kind: "fair_copy",
        model: "test-model",
        tokensIn: 200,
        tokensOut: 80,
        cost: 0.0125,
        durationMs: 40,
        status: "ok",
        error: null,
        assignmentId: stackId,
        submissionId,
      },
      {
        kind: "first_pass",
        model: "test-model",
        tokensIn: 800,
        tokensOut: 300,
        cost: 0.04,
        durationMs: 90,
        status: "ok",
        error: null,
        assignmentId: stackId,
        submissionId,
      },
    ]);
    const costs = await submissionCosts([submissionId]);
    expect(costs.get(submissionId)).toBeCloseTo(0.0525, 6);
    const runs = await getDb()
      .select()
      .from(aiRuns)
      .where(eq(aiRuns.assignmentId, stackId));
    expect(
      runs.some((run) => run.kind === "fair_copy" && run.submissionId === submissionId),
    ).toBe(true);
    expect(runs.some((run) => run.kind === "first_pass" && run.status === "ok")).toBe(
      true,
    );
    const runTotal = runs.reduce((sum, run) => sum + Number(run.cost), 0);
    expect(runTotal).toBeCloseTo(0.0535, 6);
  });

  it("loads the sample stack once", async () => {
    const db = getDb();
    const existing = await db
      .select({ id: assignments.id })
      .from(assignments)
      .where(eq(assignments.title, SAMPLE_STACK_TITLE));
    for (const row of existing) {
      await db.delete(aiRuns).where(eq(aiRuns.assignmentId, row.id));
      await deleteStack(row.id);
    }
    const first = await loadSampleStack(userId);
    const second = await loadSampleStack(userId);
    created.push(first.id);
    expect(second).toEqual({ id: first.id, created: false });
    expect(first.created).toBe(true);
    const essays = await getDb()
      .select()
      .from(submissions)
      .where(eq(submissions.assignmentId, first.id));
    expect(essays).toHaveLength(4);
    expect(essays.map((essay) => essay.studentName).sort()).toEqual([
      "Devon Brooks",
      "Jonah Ellis",
      "Maya Lin",
      "Priya Shah",
    ]);
  });
});
