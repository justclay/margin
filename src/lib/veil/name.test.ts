import { describe, expect, it } from "vitest";
import { SAMPLE_ESSAYS } from "@/lib/stack/sample";
import {
  quoteFromOriginal,
  restoreStudentName,
  STUDENT_PLACEHOLDER,
  veilEssay,
  veilEssayMap,
} from "@/lib/veil/name";
import { buildFirstPassRequest } from "@/lib/grading/prompt";

describe("name veil", () => {
  it("replaces the full name, name parts, and a name header", () => {
    const original = [
      "Name: Maya Lin",
      "",
      "Maya Lin thinks the room should stay quiet.",
      "Lin's point is specific. Maya writes about third period.",
      "The town of Lincoln is not her name.",
    ].join("\n");
    const veiled = veilEssay(original, "Maya Lin");
    expect(veiled).not.toMatch(/Maya/);
    expect(veiled).not.toMatch(/\bLin\b/);
    expect(veiled).toContain(STUDENT_PLACEHOLDER);
    expect(veiled).toContain("Lincoln");
    expect(veiled).toContain(`${STUDENT_PLACEHOLDER}'s point`);
    expect(restoreStudentName(veiled, "Maya Lin")).toContain("Maya Lin");
    expect(restoreStudentName(veiled, "Maya Lin")).not.toContain(STUDENT_PLACEHOLDER);
  });

  it("maps a veiled quote back onto the original essay", () => {
    const original = "Name: Maya Lin\n\nMaya thinks the room should stay quiet.";
    const veil = veilEssayMap(original, "Maya Lin");
    const quote = `${STUDENT_PLACEHOLDER} thinks the room should stay quiet.`;
    expect(veil.text).toContain(quote);
    expect(quoteFromOriginal(original, veil, quote)).toBe(
      "Maya thinks the room should stay quiet.",
    );
    expect(quoteFromOriginal(original, veil, "Name: [Student]")).toBe("Name: Maya Lin");
  });

  it("keeps the real name out of the first-pass request", () => {
    const essay = SAMPLE_ESSAYS[0]?.text ?? "";
    const veiled = veilEssay(essay, "Maya Lin");
    expect(veiled).not.toMatch(/Maya/);
    expect(veiled).not.toMatch(/\bLin\b/);
    const request = buildFirstPassRequest({
      essay: veiled,
      title: "Quiet reading",
      prompt: "Take a position.",
      tone: "kind",
      length: "brief",
      standingVoice: "Sound like a teacher.",
      criteria: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Claim and evidence",
          points: 6,
          levels: [{ label: "Strong", points: 6, description: "Specific." }],
        },
      ],
    });
    const packed = JSON.stringify(request);
    expect(packed).not.toContain("Maya");
    expect(packed).not.toContain("Lin");
    expect(packed).toContain("[Student]");
  });
});
