import { describe, expect, it } from "vitest";
import { clampMark, isTypingTarget, reviewShortcut } from "@/lib/review/keyboard";

describe("review keyboard shortcuts", () => {
  it("ignores keys while the teacher is typing", () => {
    expect(isTypingTarget({ tagName: "TEXTAREA" })).toBe(true);
    expect(reviewShortcut({ key: "s", target: { tagName: "input" } })).toBeNull();
    expect(
      reviewShortcut({ key: "ArrowRight", target: { tagName: "textarea" } }),
    ).toBeNull();
  });

  it("moves between students with arrows and J/K", () => {
    expect(reviewShortcut({ key: "ArrowLeft" })).toEqual({ type: "prev" });
    expect(reviewShortcut({ key: "j" })).toEqual({ type: "prev" });
    expect(reviewShortcut({ key: "ArrowRight" })).toEqual({ type: "next" });
    expect(reviewShortcut({ key: "K" })).toEqual({ type: "next" });
  });

  it("signs off, opens help, and sets a focused mark", () => {
    expect(reviewShortcut({ key: "s" })).toEqual({ type: "sign_off" });
    expect(reviewShortcut({ key: "?" })).toEqual({ type: "help" });
    expect(reviewShortcut({ key: "4" })).toEqual({ type: "set_mark", value: 4 });
    expect(reviewShortcut({ key: "ArrowDown" })).toEqual({ type: "criterion_next" });
    expect(reviewShortcut({ key: "Tab" })).toEqual({ type: "criterion_next" });
    expect(reviewShortcut({ key: "ArrowUp" })).toEqual({ type: "criterion_prev" });
  });

  it("does not steal browser chords", () => {
    expect(reviewShortcut({ key: "s", metaKey: true })).toBeNull();
    expect(clampMark(9, 0, 6)).toBe(6);
    expect(clampMark(-1, 0, 6)).toBe(0);
  });
});
