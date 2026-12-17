import { crc32 } from "node:zlib";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { pagesForTranscription } from "@/lib/faircopy/pages";
import { extractHandIn } from "@/lib/handin/extract";
import { extractPdfRange } from "@/lib/handin/pdf";
import { readPdfText } from "@/lib/pdf/read";

describe("hand-in extraction", () => {
  it("reads plain text and flags an empty file", async () => {
    const text = await extractHandIn({
      filename: "essay.txt",
      mime: "text/plain",
      data: Buffer.from("\uFEFFThe quiet room is the point.\n"),
    });
    expect(text).toEqual({ kind: "text", text: "The quiet room is the point." });
    const empty = await extractHandIn({
      filename: "empty.txt",
      mime: "text/plain",
      data: Buffer.from("   "),
    });
    expect(empty.kind).toBe("unreadable");
  });

  it("reads a Word file and does not invent text when it is empty", async () => {
    const read = await extractHandIn({
      filename: "essay.docx",
      mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      data: docx("The quiet room is the point of the library."),
    });
    expect(read.kind).toBe("text");
    if (read.kind === "text") expect(read.text).toContain("quiet room");

    const blank = await extractHandIn({
      filename: "blank.docx",
      mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      data: docx("   "),
    });
    expect(blank.kind).toBe("unreadable");
  });

  it("reads a text PDF, flags a scanned PDF, and splits page ranges", async () => {
    const readable = await essayPdf([
      "Page one argues for a quiet room in the school day.",
      "Page two answers the objection about students who will not read.",
      "Page three is Devon explaining why a timed passage is better.",
      "Page four closes Devon's argument about the project.",
    ]);
    const extracted = await extractHandIn({
      filename: "packet.pdf",
      mime: "application/pdf",
      data: readable,
    });
    expect(extracted.kind).toBe("text");
    if (extracted.kind === "text") expect(extracted.text).toContain("quiet room");

    const scanned = await essayPdf([" ", " ", " "]);
    const sparse = await extractHandIn({
      filename: "scan.pdf",
      mime: "application/pdf",
      data: scanned,
    });
    expect(sparse.kind).toBe("needs_fair_copy");

    const first = await extractPdfRange(readable, 1, 2);
    const second = await extractPdfRange(readable, 3, 4);
    const firstText = await readPdfText(first);
    const secondText = await readPdfText(second);
    expect(firstText?.pageCount).toBe(2);
    expect(firstText?.text).toContain("quiet room");
    expect(firstText?.text).not.toContain("Devon");
    expect(secondText?.text).toContain("Devon");
    expect(secondText?.text).not.toContain("quiet room");

    const rendered = await pagesForTranscription({
      filename: "scan.pdf",
      mime: "application/pdf",
      data: readable,
    });
    expect(rendered.ok).toBe(true);
    if (!rendered.ok) return;
    expect(rendered.pages.length).toBe(4);
    expect(rendered.pages.every((page) => page.mimeType === "image/jpeg")).toBe(true);
    expect(rendered.pages[0]?.data.length).toBeGreaterThan(100);
  });

  it("keeps an unreadable HEIC photo from becoming invented text", async () => {
    const read = await extractHandIn({
      filename: "scan.heic",
      mime: "image/heic",
      data: Buffer.from("this is not a heic photo"),
    });
    expect(read.kind).toBe("unreadable");
    if (read.kind === "unreadable") expect(read.note).toMatch(/HEIC/);
  });
});

async function essayPdf(pages: string[]): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  for (const text of pages) {
    const page = doc.addPage([612, 792]);
    if (text.trim()) page.drawText(text, { x: 72, y: 720, size: 12, font });
  }
  return Buffer.from(await doc.save());
}

function docx(text: string): Buffer {
  const safe = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return zipStored([
    {
      name: "[Content_Types].xml",
      data: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`),
    },
    {
      name: "_rels/.rels",
      data: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`),
    },
    {
      name: "word/document.xml",
      data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body><w:p><w:r><w:t xml:space="preserve">${safe}</w:t></w:r></w:p></w:body>
</w:document>`),
    },
  ]);
}

function zipStored(files: { name: string; data: Buffer }[]): Buffer {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name);
    const crc = crc32(file.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(file.data.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    parts.push(Buffer.concat([local, name, file.data]));
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(file.data.length, 20);
    cen.writeUInt32LE(file.data.length, 24);
    cen.writeUInt16LE(name.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([cen, name]));
    offset += 30 + name.length + file.data.length;
  }
  const centralDir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, centralDir, end]);
}
