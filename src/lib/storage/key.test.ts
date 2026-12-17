import { describe, expect, it } from "vitest";
import { classifyUpload } from "@/lib/rubric/filetype";
import { assertSafeKey, buildUploadKey } from "@/lib/storage/key";
import { safeNextPath } from "@/lib/http/next-path";
import { safeErrorMessage } from "@/lib/errors";
import { estimateCostUsd } from "@/lib/ai/cost";

describe("uploads and small guards", () => {
  it("classifies the file kinds Margin accepts", () => {
    expect(classifyUpload("rubric.PDF", "")).toBe("pdf");
    expect(classifyUpload("notes.docx", "application/octet-stream")).toBe("docx");
    expect(classifyUpload("notes.txt", "")).toBe("text");
    expect(classifyUpload("scan.heic", "")).toBe("image");
    expect(classifyUpload("photo.jpg", "image/jpeg")).toBe("image");
    expect(classifyUpload("scan.webp", "image/webp")).toBe("image");
    expect(classifyUpload("old.doc", "application/msword")).toBeNull();
  });

  it("builds a storage key that cannot climb out of the folder", () => {
    const key = buildUploadKey("../secret rubric!.pdf");
    expect(key.startsWith("rubrics/")).toBe(true);
    expect(key.includes("..")).toBe(false);
    expect(() => assertSafeKey("../secret")).toThrow(/unsafe/i);
  });

  it("keeps sign-in redirects on this site", () => {
    expect(safeNextPath("/rubrics")).toBe("/rubrics");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("/sign-in")).toBe("/");
  });

  it("redacts connection strings and API-key shapes from errors", () => {
    const message = safeErrorMessage(
      new Error(
        "failed mysql://margin:secret@127.0.0.1:3306/margin postgresql://margin:secret@localhost:5432/margin token AIzaSyA1234567890abcdef",
      ),
    );
    expect(message).not.toContain("secret");
    expect(message).not.toContain("AIza");
    expect(message).toContain("[redacted]");
  });

  it("estimates model cost from token counts", () => {
    expect(
      estimateCostUsd(1_000_000, 1_000_000, {
        inputPerMillion: 0.3,
        outputPerMillion: 2.5,
      }),
    ).toBe(2.8);
  });
});
