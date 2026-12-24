import { describe, expect, it } from "vitest";
import { parseHandInCsv } from "@/lib/handin/csv";
import { studentNameFromFilename } from "@/lib/handin/names";
import { previewZipHandIn } from "@/lib/handin/zip";
import { canvasGradebookCsv } from "@/lib/takehome/export";
import { writeZip, readZip } from "@/lib/zip/archive";

describe("bulk hand-in names", () => {
  it("derives a student name from a filename", () => {
    expect(studentNameFromFilename("Avery_Cole_essay.docx")).toBe("Avery Cole");
    expect(studentNameFromFilename("jordan-ellis-final.pdf")).toBe("Jordan Ellis");
  });
});

describe("CSV hand-in", () => {
  it("reads student names, optional ids, and essay text", () => {
    const parsed = parseHandInCsv(
      'Student Name,ID,Essay\n"Avery Cole",1,"The bell is early."\nJordan Ellis,2,Practice ends late.\n',
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]?.studentName).toBe("Avery Cole");
    expect(parsed.rows[0]?.studentId).toBe("1");
    expect(parsed.rows[0]?.text).toBe("The bell is early.");
  });
});

describe("ZIP archive", () => {
  it("round-trips essay files and previews names", () => {
    const zip = writeZip([
      { name: "Avery_Cole.txt", data: Buffer.from("The bell is early.") },
      { name: "__MACOSX/._Avery_Cole.txt", data: Buffer.from("skip") },
    ]);
    const entries = readZip(zip);
    expect(entries.some((entry) => entry.name === "Avery_Cole.txt")).toBe(true);
    const preview = previewZipHandIn(zip);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    expect(preview.items).toHaveLength(1);
    expect(preview.items[0]?.suggestedName).toBe("Avery Cole");
  });
});

describe("take home csv helper", () => {
  it("keeps canvasGradebookCsv exported", () => {
    expect(typeof canvasGradebookCsv).toBe("function");
  });
});
