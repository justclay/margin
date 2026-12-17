import { geminiClient } from "@/lib/ai/gemini";
import { recordAiRuns } from "@/lib/ai/record";
import type { AiClient } from "@/lib/ai/types";
import { alignGrade } from "@/lib/grading/align";
import { runLimited } from "@/lib/grading/batch";
import { gradeEssay } from "@/lib/grading/grade";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { submissions } from "@/lib/db/schema";
import { geminiConfigured } from "@/lib/env";
import { safeErrorMessage } from "@/lib/errors";
import { ensureSettings } from "@/lib/settings";
import { identityVeil, veilEssayMap } from "@/lib/veil/name";
import {
  claimReady,
  countReady,
  getSubmission,
  markGradingFailed,
  persistFirstPass,
  stackRubric,
} from "@/lib/stack/store";

const BATCH_LIMIT = 2;

export type BatchProgress = {
  graded: number;
  failed: number;
  remaining: number;
  error?: string;
};

export async function gradeStackBatch(input: {
  stackId: string;
  userId: string;
  limit?: number;
  client?: AiClient;
  sleep?: (ms: number) => Promise<void>;
}): Promise<BatchProgress> {
  const loaded = await stackRubric(input.stackId);
  if (!loaded) {
    return {
      graded: 0,
      failed: 0,
      remaining: 0,
      error: "Choose a rubric before First pass.",
    };
  }
  const client =
    input.client ??
    (geminiConfigured() ? geminiClient((await ensureSettings()).model) : null);
  const remainingBefore = await countReady(input.stackId);
  if (!client) {
    return {
      graded: 0,
      failed: 0,
      remaining: remainingBefore,
      error: "First pass needs GEMINI_API_KEY on this server.",
    };
  }

  const criteria = loaded.rubric.criteria.flatMap((line) =>
    line.id
      ? [
          {
            id: line.id,
            name: line.name,
            points: line.points,
            levels: line.levels,
          },
        ]
      : [],
  );
  const claimed = await claimReady(input.stackId, input.limit ?? BATCH_LIMIT);
  const settings = await ensureSettings();
  const outcomes = await gradeIds({
    ids: claimed,
    limit: input.limit ?? BATCH_LIMIT,
    client,
    stack: loaded.stack,
    stackId: input.stackId,
    userId: input.userId,
    criteria,
    standingVoice: settings.voice,
    sleep: input.sleep,
  });
  return {
    graded: outcomes.filter((outcome) => outcome === "graded").length,
    failed: outcomes.filter((outcome) => outcome === "failed").length,
    remaining: await countReady(input.stackId),
  };
}

export async function gradeThisEssay(input: {
  stackId: string;
  submissionId: string;
  userId: string;
  client?: AiClient;
  sleep?: (ms: number) => Promise<void>;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const loaded = await stackRubric(input.stackId);
  if (!loaded) return { ok: false, error: "Choose a rubric before First pass." };
  const essay = await getSubmission(input.submissionId);
  if (!essay || essay.assignmentId !== input.stackId) {
    return { ok: false, error: "That hand-in is no longer in the stack." };
  }
  if (
    essay.status === "needs_fair_copy" ||
    essay.status === "fair_copy" ||
    essay.fairCopyState === "needed" ||
    essay.fairCopyState === "drafted"
  ) {
    return { ok: false, error: "Approve the fair copy before First pass." };
  }
  if (!essay.essayText?.trim()) {
    return { ok: false, error: "There is no essay text to read." };
  }
  const client =
    input.client ??
    (geminiConfigured() ? geminiClient((await ensureSettings()).model) : null);
  if (!client)
    return { ok: false, error: "First pass needs GEMINI_API_KEY on this server." };
  await getDb()
    .update(submissions)
    .set({ status: "grading", updatedAt: new Date() })
    .where(
      and(eq(submissions.id, essay.id), eq(submissions.assignmentId, input.stackId)),
    );
  const criteria = loaded.rubric.criteria.flatMap((line) =>
    line.id
      ? [{ id: line.id, name: line.name, points: line.points, levels: line.levels }]
      : [],
  );
  const settings = await ensureSettings();
  const [outcome] = await gradeIds({
    ids: [essay.id],
    limit: 1,
    client,
    stack: loaded.stack,
    stackId: input.stackId,
    userId: input.userId,
    criteria,
    standingVoice: settings.voice,
    sleep: input.sleep,
  });
  return outcome === "graded"
    ? { ok: true }
    : {
        ok: false,
        error: "First pass could not finish this essay. It is flagged for a second look.",
      };
}

async function gradeIds(input: {
  ids: string[];
  limit: number;
  client: AiClient;
  stack: {
    title: string;
    prompt: string | null;
    voiceTone: string;
    voiceLength: string;
    nameVeil: boolean;
  };
  stackId: string;
  userId: string;
  criteria: {
    id: string;
    name: string;
    points: number;
    levels: { label: string; points: number; description: string }[];
  }[];
  standingVoice: string;
  sleep?: (ms: number) => Promise<void>;
}) {
  return runLimited(input.ids, input.limit, async (submissionId) => {
    try {
      const essay = await getSubmission(submissionId);
      const text = essay?.essayText?.trim() ?? "";
      if (!essay || !text) {
        await markGradingFailed(submissionId, "There is no essay text to read.");
        return "failed" as const;
      }
      const veil = input.stack.nameVeil
        ? veilEssayMap(text, essay.studentName)
        : identityVeil(text);
      const outcome = await gradeEssay({
        client: input.client,
        essay: veil.text,
        title: input.stack.title,
        prompt: input.stack.prompt,
        tone: input.stack.voiceTone,
        length: input.stack.voiceLength,
        standingVoice: input.standingVoice,
        criteria: input.criteria,
        sleep: input.sleep,
      });
      await recordAiRuns(
        input.userId,
        outcome.runs.map((run) => ({
          ...run,
          kind: "first_pass",
          assignmentId: input.stackId,
          submissionId,
        })),
      );
      if (!outcome.ok) {
        await markGradingFailed(submissionId, outcome.error);
        return "failed" as const;
      }
      await persistFirstPass(
        submissionId,
        alignGrade({
          original: text,
          veil,
          grade: outcome.grade,
          studentName: essay.studentName,
          veiled: input.stack.nameVeil,
        }),
      );
      return "graded" as const;
    } catch (error) {
      console.error(safeErrorMessage(error));
      await markGradingFailed(
        submissionId,
        "First pass stopped on this essay. It is flagged for a second look.",
      );
      return "failed" as const;
    }
  });
}
