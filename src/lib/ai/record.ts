import { getDb } from "@/lib/db";
import { aiRuns } from "@/lib/db/schema";
import type { AiRunRecord } from "@/lib/ai/types";

export async function recordAiRuns(userId: string, runs: AiRunRecord[]) {
  if (runs.length === 0) return;
  await getDb()
    .insert(aiRuns)
    .values(
      runs.map((run) => ({
        userId,
        kind: run.kind,
        model: run.model,
        tokensIn: run.tokensIn,
        tokensOut: run.tokensOut,
        cost: run.cost,
        durationMs: run.durationMs,
        error: run.error,
      })),
    );
}
