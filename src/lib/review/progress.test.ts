import { describe, expect, it } from "vitest";
import {
  canOpenFinishedEssay,
  firstPassPhase,
  firstPassPhaseLabel,
  firstPassStillRunning,
} from "@/lib/review/progress";

describe("live first pass progress", () => {
  it("maps queued, grading, ready, and second look", () => {
    expect(firstPassPhaseLabel(firstPassPhase("ready"))).toBe("Queued");
    expect(firstPassPhaseLabel(firstPassPhase("grading"))).toBe("Grading");
    expect(firstPassPhaseLabel(firstPassPhase("graded"))).toBe("Ready");
    expect(firstPassPhaseLabel(firstPassPhase("second_look", true))).toBe("Second look");
  });

  it("lets the teacher open essays that already finished", () => {
    expect(canOpenFinishedEssay("graded")).toBe(true);
    expect(canOpenFinishedEssay("second_look")).toBe(true);
    expect(canOpenFinishedEssay("grading")).toBe(false);
    expect(firstPassStillRunning([{ status: "grading" }, { status: "graded" }])).toBe(
      true,
    );
    expect(firstPassStillRunning([{ status: "graded" }, { status: "signed_off" }])).toBe(
      false,
    );
  });
});
