import { describe, expect, it } from "vitest";
import {
  canvasText,
  googleDocExportUrl,
  googleDocUrl,
  htmlToText,
} from "@/lib/canvas/html";

describe("Canvas HTML", () => {
  it("turns a text-entry body into readable essay text", () => {
    expect(htmlToText("<p>The first bell is too early.</p><p>Here is why.</p>")).toBe(
      "The first bell is too early.\n\nHere is why.",
    );
    expect(canvasText("Plain sentence.")).toBe("Plain sentence.");
  });

  it("finds a Google Doc link and its export URL", () => {
    const url = "https://docs.google.com/document/d/abc123XYZ/edit?usp=sharing";
    expect(googleDocUrl(`See ${url}`)).toBe(
      "https://docs.google.com/document/d/abc123XYZ",
    );
    expect(googleDocExportUrl(url)).toBe(
      "https://docs.google.com/document/d/abc123XYZ/export?format=txt",
    );
  });
});
