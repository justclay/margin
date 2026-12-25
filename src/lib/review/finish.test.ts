import { describe, expect, it } from "vitest";
import { finishHeadline, stackIsFinished } from "@/lib/review/finish";
import { pauseConfirmation, resumeEssayId } from "@/lib/review/pause";
import { nextUnsignedEssay, reviewRailPill } from "@/lib/review/rail";

const essays = [
  { id: "1", studentName: "Maya Lin", status: "signed_off", secondLook: false },
  { id: "2", studentName: "Devon Brooks", status: "graded", secondLook: false },
  { id: "3", studentName: "Jonah Ellis", status: "second_look", secondLook: true },
];

describe("stack finish and pause helpers", () => {
  it("detects a finished stack only when every essay is signed off", () => {
    expect(stackIsFinished(essays)).toBe(false);
    expect(stackIsFinished(essays.map(() => ({ status: "signed_off" })))).toBe(true);
    expect(finishHeadline(28)).toBe(
      "Stack finished. 28 essays off your plate — close the laptop.",
    );
  });

  it("labels the rail and finds the next unsigned essay", () => {
    expect(reviewRailPill(essays[1]!, "2")).toBe("Reading now");
    expect(reviewRailPill(essays[0]!, "2")).toBe("Signed off");
    expect(reviewRailPill(essays[2]!, "2")).toBe("Second look");
    expect(nextUnsignedEssay(essays, "1")?.id).toBe("2");
  });

  it("writes a guilt-free pause confirmation and resume target", () => {
    expect(pauseConfirmation({ essays, currentId: "2" })).toMatch(
      /Saved your spot at Essay 2/,
    );
    expect(resumeEssayId(essays, "3")).toBe("3");
    expect(resumeEssayId(essays, "missing")).toBe("2");
  });
});
