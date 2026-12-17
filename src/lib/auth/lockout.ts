import {
  EMAIL_FAILURE_LIMIT,
  IP_FAILURE_LIMIT,
  LOCKOUT_WINDOW_MS,
} from "@/lib/auth/constants";

export type LoginAttemptRecord = {
  email: string;
  ip: string;
  succeeded: boolean;
  createdAt: Date;
};

export type LockoutDecision =
  | { locked: false }
  | { locked: true; retryAt: Date; scope: "email" | "ip"; minutes: number };

function retryAt(times: Date[], limit: number, windowMs: number): Date | null {
  if (times.length < limit) return null;
  const sorted = [...times].sort((a, b) => a.getTime() - b.getTime());
  const boundary = sorted[sorted.length - limit];
  if (!boundary) return null;
  return new Date(boundary.getTime() + windowMs);
}

export function assessLockout(
  attempts: LoginAttemptRecord[],
  email: string,
  ip: string,
  now: Date,
  options?: { windowMs?: number; emailLimit?: number; ipLimit?: number },
): LockoutDecision {
  const windowMs = options?.windowMs ?? LOCKOUT_WINDOW_MS;
  const emailLimit = options?.emailLimit ?? EMAIL_FAILURE_LIMIT;
  const ipLimit = options?.ipLimit ?? IP_FAILURE_LIMIT;
  const since = now.getTime() - windowMs;
  const recent = attempts.filter((attempt) => attempt.createdAt.getTime() >= since);

  const emailRecent = recent.filter((attempt) => attempt.email === email);
  const lastSuccess = emailRecent
    .filter((attempt) => attempt.succeeded)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  const emailFailures = emailRecent
    .filter(
      (attempt) =>
        !attempt.succeeded &&
        (!lastSuccess || attempt.createdAt.getTime() > lastSuccess.createdAt.getTime()),
    )
    .map((attempt) => attempt.createdAt);
  const ipFailures = recent
    .filter((attempt) => attempt.ip === ip && !attempt.succeeded)
    .map((attempt) => attempt.createdAt);

  const emailRetry = retryAt(emailFailures, emailLimit, windowMs);
  const ipRetry = retryAt(ipFailures, ipLimit, windowMs);
  const chosen =
    emailRetry && ipRetry
      ? emailRetry.getTime() <= ipRetry.getTime()
        ? { retryAt: emailRetry, scope: "email" as const }
        : { retryAt: ipRetry, scope: "ip" as const }
      : emailRetry
        ? { retryAt: emailRetry, scope: "email" as const }
        : ipRetry
          ? { retryAt: ipRetry, scope: "ip" as const }
          : null;

  if (!chosen) return { locked: false };
  const minutes = Math.max(
    1,
    Math.ceil((chosen.retryAt.getTime() - now.getTime()) / 60000),
  );
  return { locked: true, retryAt: chosen.retryAt, scope: chosen.scope, minutes };
}

export function lockoutMessage(minutes: number): string {
  const unit = minutes === 1 ? "minute" : "minutes";
  return `Too many tries. Give it about ${minutes} ${unit}, then try again.`;
}
