import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { submissions } from "@/lib/db/schema";
import { touchStack } from "@/lib/stack/store";

export const RETURN_STATUSES = [
  "not_returned",
  "returning",
  "returned",
  "error",
] as const;

export type ReturnStatus = (typeof RETURN_STATUSES)[number];

export function isReturnStatus(value: string): value is ReturnStatus {
  return (RETURN_STATUSES as readonly string[]).includes(value);
}

export async function recordReturnStatus(input: {
  stackId: string;
  submissionId: string;
  status: "returning" | "returned" | "error";
  error?: string | null;
  httpStatus?: number | null;
  postedGrade?: number | null;
  withPdf?: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = getDb();
  const [essay] = await db
    .select()
    .from(submissions)
    .where(
      and(
        eq(submissions.id, input.submissionId),
        eq(submissions.assignmentId, input.stackId),
      ),
    )
    .limit(1);
  if (!essay) return { ok: false, error: "That essay is no longer in the stack." };
  const now = new Date();
  const attempts =
    input.status === "returning" ? essay.returnAttempts + 1 : essay.returnAttempts;
  const errorText =
    input.status === "error" ? formatReturnError(input.error, input.httpStatus) : null;
  await db
    .update(submissions)
    .set({
      returnStatus: input.status,
      returnAttempts: attempts,
      returnError: input.status === "returned" ? input.error?.trim() || null : errorText,
      returnedAt: input.status === "returned" ? now : essay.returnedAt,
      returnedGrade:
        input.status === "returned"
          ? (input.postedGrade ?? essay.returnedGrade)
          : essay.returnedGrade,
      returnedWithPdf:
        input.status === "returned" ? Boolean(input.withPdf) : essay.returnedWithPdf,
      updatedAt: now,
    })
    .where(eq(submissions.id, essay.id));
  await touchStack(input.stackId);
  return { ok: true };
}

export async function markRetryFailed(stackId: string): Promise<number> {
  const db = getDb();
  const failed = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(
      and(eq(submissions.assignmentId, stackId), eq(submissions.returnStatus, "error")),
    );
  if (failed.length === 0) return 0;
  await db
    .update(submissions)
    .set({
      returnStatus: "not_returned",
      returnError: null,
      updatedAt: new Date(),
    })
    .where(
      inArray(
        submissions.id,
        failed.map((row) => row.id),
      ),
    );
  await touchStack(stackId);
  return failed.length;
}

export async function savePdfChoices(input: {
  stackId: string;
  includePdf: boolean;
  submissionIds?: string[];
}): Promise<void> {
  const db = getDb();
  const rows = await db
    .select({
      id: submissions.id,
      signedOffAt: submissions.signedOffAt,
      status: submissions.status,
    })
    .from(submissions)
    .where(eq(submissions.assignmentId, input.stackId));
  const wanted = new Set(input.submissionIds ?? []);
  const ids = rows
    .filter((row) => Boolean(row.signedOffAt) || row.status === "signed_off")
    .filter((row) => wanted.size === 0 || wanted.has(row.id))
    .map((row) => row.id);
  if (ids.length === 0) return;
  await db
    .update(submissions)
    .set({ returnIncludePdf: input.includePdf, updatedAt: new Date() })
    .where(inArray(submissions.id, ids));
  await touchStack(input.stackId);
}

function formatReturnError(
  message: string | null | undefined,
  httpStatus: number | null | undefined,
): string {
  const detail = (message ?? "").trim() || "Canvas did not take this return.";
  if (httpStatus && !detail.includes(String(httpStatus))) {
    return `${httpStatus}: ${detail}`.slice(0, 2000);
  }
  return detail.slice(0, 2000);
}
