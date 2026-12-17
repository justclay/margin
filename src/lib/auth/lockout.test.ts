import { describe, expect, it } from "vitest";
import { assessLockout, type LoginAttemptRecord } from "@/lib/auth/lockout";

const windowMs = 15 * 60 * 1000;
const now = new Date("2026-12-17T12:00:00Z");

function attempt(
  minutesAgo: number,
  extras?: Partial<LoginAttemptRecord>,
): LoginAttemptRecord {
  return {
    email: "natalie@example.com",
    ip: "10.0.0.8",
    succeeded: false,
    createdAt: new Date(now.getTime() - minutesAgo * 60 * 1000),
    ...extras,
  };
}

describe("assessLockout", () => {
  it("allows four recent failures", () => {
    const decision = assessLockout(
      [1, 2, 3, 4].map((minutes) => attempt(minutes)),
      "natalie@example.com",
      "10.0.0.8",
      now,
      {
        windowMs,
      },
    );
    expect(decision.locked).toBe(false);
  });

  it("locks on the fifth failure and names when the window opens", () => {
    const decision = assessLockout(
      [1, 2, 3, 4, 5].map((minutes) => attempt(minutes)),
      "natalie@example.com",
      "10.0.0.8",
      now,
      {
        windowMs,
        emailLimit: 5,
      },
    );
    expect(decision.locked).toBe(true);
    if (!decision.locked) return;
    expect(decision.scope).toBe("email");
    expect(decision.retryAt.toISOString()).toBe(
      new Date(now.getTime() - 5 * 60 * 1000 + windowMs).toISOString(),
    );
  });

  it("ignores failures outside the window and after a successful sign-in", () => {
    const attempts = [
      attempt(3),
      attempt(2, { succeeded: true }),
      attempt(1),
      attempt(20),
    ];
    const decision = assessLockout(attempts, "natalie@example.com", "10.0.0.8", now, {
      windowMs,
      emailLimit: 5,
    });
    expect(decision.locked).toBe(false);
  });

  it("locks a noisy address even when each email stays under the limit", () => {
    const attempts = Array.from({ length: 20 }, (_, index) =>
      attempt(1, { email: `person${index}@example.com`, ip: "10.1.1.1" }),
    );
    const decision = assessLockout(attempts, "person0@example.com", "10.1.1.1", now, {
      windowMs,
      ipLimit: 20,
    });
    expect(decision.locked).toBe(true);
    if (decision.locked) expect(decision.scope).toBe("ip");
  });
});
