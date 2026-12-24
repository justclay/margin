import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/lib/db";
import {
  assignments,
  comments,
  criteria,
  grades,
  rubrics,
  submissions,
  users,
} from "@/lib/db/schema";
import { databaseUrl } from "@/lib/env";
import { addCsvHandIn, addZipHandIn } from "@/lib/stack/intake";
import { createStack, signOffEssay } from "@/lib/stack/store";
import {
  canvasGradebookCsv,
  scoreSheetCsv,
  stackBackupJson,
} from "@/lib/takehome/export";
import { writeZip } from "@/lib/zip/archive";
import { loadReturnPayload, loadReturnSheet } from "@/lib/return/payload";
import { recordReturnStatus } from "@/lib/return/status";
import { feedbackPdfForEssay } from "@/lib/return/load-pdf";
import { pdfMetadataReport } from "@/lib/return/pdf";

const ready = Boolean(databaseUrl());

describe.skipIf(!ready)("return payload, status, and take home", () => {
  const userId = randomUUID();
  let stackId = "";
  let signedId = "";
  let unsignedId = "";

  afterAll(async () => {
    if (!ready) return;
    const db = getDb();
    if (stackId) {
      const essays = await db
        .select({ id: submissions.id })
        .from(submissions)
        .where(eq(submissions.assignmentId, stackId));
      for (const essay of essays) {
        await db.delete(comments).where(eq(comments.submissionId, essay.id));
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
    }
    await db.delete(users).where(eq(users.id, userId));
    await closeDb();
  });

  it("returns only signed-off essays with exact point sums and rubric mapping", async () => {
    const db = getDb();
    await db.insert(users).values({
      id: userId,
      email: `${userId}@example.com`,
      passwordHash: "not-a-login",
      name: "Return Teacher",
      role: "teacher",
    });
    const rubricId = randomUUID();
    await db.insert(rubrics).values({
      id: rubricId,
      name: "Later start time",
      source: "canvas",
      scale: "points",
      status: "ready",
    });
    const claimId = randomUUID();
    const evidenceId = randomUUID();
    await db.insert(criteria).values([
      {
        id: claimId,
        rubricId,
        name: "Claim",
        points: 8,
        levelDescriptions: [{ label: "Clear", points: 8, description: "" }],
        sortOrder: 0,
        canvasCriterionId: "claim",
      },
      {
        id: evidenceId,
        rubricId,
        name: "Evidence",
        points: 12,
        levelDescriptions: [{ label: "Enough", points: 12, description: "" }],
        sortOrder: 1,
        canvasCriterionId: "evidence",
      },
    ]);
    const canvasDomain = `return-${userId.slice(0, 8)}.example`;
    const canvasAssignmentId = `asg-${userId.slice(0, 8)}`;
    stackId = await createStack({
      title: "Later start time",
      prompt: "Should the bell move?",
      userId,
      voiceTone: "kind",
      voiceLength: "medium",
      nameVeil: true,
    });
    await db
      .update(assignments)
      .set({
        canvasDomain,
        canvasCourseId: "101",
        canvasAssignmentId,
        canvasRubricId: rubricId,
        canvasPostManually: true,
        postingPolicy: "hold",
        pointsPossible: 20,
      })
      .where(eq(assignments.id, stackId));

    signedId = randomUUID();
    unsignedId = randomUUID();
    await db.insert(submissions).values([
      {
        id: signedId,
        assignmentId: stackId,
        canvasUserId: "1",
        studentName: "Avery Cole",
        essayText: "The first bell is too early.",
        sourceType: "paste",
        intake: "paste",
        status: "graded",
        overallNote: "The claim is easy to find.",
      },
      {
        id: unsignedId,
        assignmentId: stackId,
        canvasUserId: "2",
        studentName: "Jordan Ellis",
        essayText: "Practice would end after dark.",
        sourceType: "paste",
        intake: "paste",
        status: "graded",
        overallNote: "Needs a clearer claim.",
      },
    ]);
    await db.insert(grades).values([
      { submissionId: signedId, criterionId: claimId, finalMark: 8, evidenceQuotes: [] },
      {
        submissionId: signedId,
        criterionId: evidenceId,
        finalMark: 10,
        evidenceQuotes: [],
      },
      {
        submissionId: unsignedId,
        criterionId: claimId,
        finalMark: 6,
        evidenceQuotes: [],
      },
      {
        submissionId: unsignedId,
        criterionId: evidenceId,
        finalMark: 8,
        evidenceQuotes: [],
      },
    ]);
    await db.insert(comments).values({
      submissionId: signedId,
      criterionId: claimId,
      text: "The position is in the first sentence.",
      author: "teacher",
    });
    const signed = await signOffEssay(signedId);
    expect(signed.ok).toBe(true);

    const sheet = await loadReturnSheet(stackId);
    expect(sheet?.unsignedLeftOut).toBe(1);
    expect(sheet?.rows.filter((row) => row.signedOff)).toHaveLength(1);

    const payload = await loadReturnPayload({ stackId });
    expect(payload?.submissions).toHaveLength(1);
    expect(payload?.submissions[0]?.postedGrade).toBe(18);
    expect(payload?.submissions[0]?.rubricAssessment.claim?.points).toBe(8);
    expect(payload?.submissions[0]?.rubricAssessment.evidence?.points).toBe(10);
    expect(payload?.submissions[0]?.commentText).toContain("claim is easy");
    expect(JSON.stringify(payload)).not.toMatch(/graded with margin/i);
    expect(payload?.submissions[0]?.pdfFilename).toBe("avery-cole-feedback.pdf");

    const pdf = await feedbackPdfForEssay({ stackId, submissionId: signedId });
    expect(pdf.ok).toBe(true);
    if (pdf.ok) {
      const meta = pdfMetadataReport(pdf.bytes);
      expect(meta.creator.toLowerCase()).not.toContain("margin");
      expect(meta.producer.toLowerCase()).not.toContain("margin");
    }

    await recordReturnStatus({
      stackId,
      submissionId: signedId,
      status: "error",
      error: "Canvas did not take this return.",
      httpStatus: 500,
    });
    const failed = await loadReturnPayload({ stackId, retryFailedOnly: true });
    expect(failed?.submissions).toHaveLength(1);

    await recordReturnStatus({
      stackId,
      submissionId: signedId,
      status: "returned",
      postedGrade: 18,
      withPdf: false,
    });
    const remaining = await loadReturnPayload({ stackId });
    expect(remaining?.submissions).toHaveLength(0);
    const again = await loadReturnPayload({ stackId, includeReturned: true });
    expect(again?.submissions).toHaveLength(1);

    const gradebook = await canvasGradebookCsv(stackId);
    expect(gradebook).toContain("Avery Cole");
    expect(gradebook).toContain("18");
    const scores = await scoreSheetCsv(stackId);
    expect(scores).toContain("Claim");
    const backup = (await stackBackupJson(stackId)) as {
      submissions: { studentName: string }[];
    };
    expect(backup.submissions.length).toBe(2);
  });

  it("imports CSV and ZIP hand-ins", async () => {
    const csv = await addCsvHandIn({
      stackId,
      csvText: "Student Name,Essay\nSamir Patel,The school should start later.\n",
    });
    expect(csv.ok).toBe(true);
    const zip = writeZip([
      { name: "Riley_Chen.txt", data: Buffer.from("A later start would help the bus.") },
    ]);
    const handed = await addZipHandIn({
      stackId,
      data: zip,
      names: { "Riley_Chen.txt": "Riley Chen" },
    });
    expect(handed.ok).toBe(true);
  });
});
