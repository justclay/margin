import { describe, expect, it } from "vitest";
import { minutesLeft, secondsPerEssay, timeLeftCue } from "@/lib/review/time-left";

describe("time-left estimator", () => {
  it("uses a calm default of about 8 minutes for 10 essays", () => {
    expect(timeLeftCue({ remaining: 10 })).toBe("10 essays left — about 8 minutes");
    expect(minutesLeft({ remaining: 10 })).toBe(8);
  });

  it("adapts to the teacher's pace after a few signed-off essays", () => {
    const pace = secondsPerEssay({
      remaining: 6,
      signedOffThisSession: 3,
      elapsedMs: 6 * 60 * 1000,
    });
    expect(pace).toBe(120);
    expect(
      timeLeftCue({ remaining: 6, signedOffThisSession: 3, elapsedMs: 6 * 60 * 1000 }),
    ).toBe("6 essays left — about 12 minutes");
  });

  it("stays quiet when nothing is left", () => {
    expect(timeLeftCue({ remaining: 0 })).toBe(
      "Every essay in this stack is signed off.",
    );
  });
});
