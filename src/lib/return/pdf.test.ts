import { describe, expect, it } from "vitest";
import { containsMarginBreadcrumb } from "@/lib/return/branding";
import { overallCommentText } from "@/lib/return/comment";
import { feedbackPdfFilename } from "@/lib/return/filename";
import { buildFeedbackPdf, pdfMetadataReport } from "@/lib/return/pdf";

describe("unbranded feedback PDF", () => {
  it("uses a neutral filename and blank creator metadata", async () => {
    const pdf = await buildFeedbackPdf({
      studentName: "Avery Cole",
      assignmentTitle: "Later start time",
      essayText: "The first bell is too early.",
      overallNote: "The claim is easy to find.",
      total: 18,
      possible: 20,
      criteria: [
        { name: "Claim", points: 8, max: 8, comments: ["Clear position."] },
        { name: "Evidence", points: 10, max: 12, comments: ["Add one more example."] },
      ],
      notes: [{ passage: "too early", text: "This is the claim." }],
    });
    expect(pdf.filename).toBe("avery-cole-feedback.pdf");
    expect(pdf.filename.includes("margin")).toBe(false);
    const meta = pdfMetadataReport(pdf.bytes);
    expect(meta.creator.toLowerCase()).not.toContain("margin");
    expect(meta.producer.toLowerCase()).not.toContain("margin");
    expect(meta.producer.toLowerCase()).not.toContain("pdf-lib");
    expect(meta.raw.toLowerCase()).not.toContain("graded with margin");
    expect(Buffer.from(pdf.bytes).subarray(0, 4).toString()).toBe("%PDF");
  });

  it("falls back to essay-feedback.pdf when the name is empty", () => {
    expect(feedbackPdfFilename("   ")).toBe("essay-feedback.pdf");
  });
});

describe("Canvas comments", () => {
  it("strips Margin URLs and branding from the teacher comment", () => {
    const text = overallCommentText({
      overallNote:
        "Clear claim. Graded with Margin https://hollow-briars.1wp.site/stacks/abc",
      notes: [],
    });
    expect(text.toLowerCase()).not.toContain("graded with margin");
    expect(text).not.toContain("http");
    expect(containsMarginBreadcrumb(text)).toBe(false);
  });
});
