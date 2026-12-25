import { describe, expect, it } from "vitest";
import { BREAK_AFTER_MS, shouldShowBreakNudge } from "@/lib/review/nudge";

describe("break nudges", () => {
  it("stays off until the teacher turns it on, then waits 25 minutes", () => {
    expect(
      shouldShowBreakNudge({
        enabled: false,
        startedAt: 0,
        now: BREAK_AFTER_MS + 1,
        dismissed: false,
      }),
    ).toBe(false);
    expect(
      shouldShowBreakNudge({
        enabled: true,
        startedAt: 0,
        now: BREAK_AFTER_MS - 1,
        dismissed: false,
      }),
    ).toBe(false);
    expect(
      shouldShowBreakNudge({
        enabled: true,
        startedAt: 0,
        now: BREAK_AFTER_MS,
        dismissed: false,
      }),
    ).toBe(true);
    expect(
      shouldShowBreakNudge({
        enabled: true,
        startedAt: 0,
        now: BREAK_AFTER_MS,
        dismissed: true,
      }),
    ).toBe(false);
  });
});
