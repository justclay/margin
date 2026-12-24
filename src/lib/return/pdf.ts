import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { formatPoints } from "@/lib/format";
import { feedbackPdfFilename } from "@/lib/return/filename";

export type FeedbackPdfInput = {
  studentName: string;
  assignmentTitle: string;
  essayText: string;
  overallNote: string | null;
  total: number | null;
  possible: number | null;
  criteria: {
    name: string;
    points: number | null;
    max: number;
    comments: string[];
  }[];
  notes: { passage: string | null; text: string }[];
};

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 54;
const INK = rgb(0.23, 0.21, 0.18);
const SOFT = rgb(0.4, 0.37, 0.33);

export async function buildFeedbackPdf(
  input: FeedbackPdfInput,
): Promise<{ bytes: Uint8Array; filename: string }> {
  const doc = await PDFDocument.create();
  doc.setTitle(input.assignmentTitle.slice(0, 120) || "Essay feedback");
  doc.setAuthor("");
  doc.setSubject("");
  doc.setKeywords([]);
  doc.setCreator("");
  doc.setProducer("");
  const body = await doc.embedFont(StandardFonts.TimesRoman);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const writer = new PdfWriter(doc, body, bold);

  writer.heading(input.assignmentTitle || "Essay");
  writer.line(input.studentName, bold, 13);
  if (input.total != null) {
    const possible = input.possible != null ? ` of ${formatPoints(input.possible)}` : "";
    writer.line(`${formatPoints(input.total)}${possible}`, body, 12);
  }
  writer.gap(10);

  if (input.criteria.length > 0) {
    writer.heading("Marks");
    for (const line of input.criteria) {
      const score =
        line.points == null
          ? `— / ${formatPoints(line.max)}`
          : `${formatPoints(line.points)} / ${formatPoints(line.max)}`;
      writer.line(`${line.name}: ${score}`, bold, 12);
      for (const comment of line.comments) {
        writer.paragraph(comment);
      }
      writer.gap(6);
    }
  }

  if (input.overallNote?.trim()) {
    writer.heading("Comment");
    writer.paragraph(input.overallNote.trim());
  }

  if (input.notes.length > 0) {
    writer.heading("Notes");
    for (const note of input.notes) {
      if (note.passage?.trim()) {
        writer.paragraph(`“${note.passage.trim()}”`, SOFT);
      }
      writer.paragraph(note.text);
      writer.gap(4);
    }
  }

  if (input.essayText.trim()) {
    writer.heading("Essay");
    writer.paragraph(input.essayText.trim());
  }

  const raw = await doc.save({ useObjectStreams: false });
  return {
    bytes: neutralizePdfMetadata(raw),
    filename: feedbackPdfFilename(input.studentName),
  };
}

export function neutralizePdfMetadata(bytes: Uint8Array): Uint8Array {
  let text = Buffer.from(bytes).toString("latin1");
  text = blankPdfLiteral(text, "Producer");
  text = blankPdfLiteral(text, "Creator");
  text = text.replace(/pdf-lib \(https:\/\/github.com\/Hopding\/pdf-lib\)/g, (match) =>
    " ".repeat(match.length),
  );
  text = text.replace(/pdf-lib/g, (match) => " ".repeat(match.length));
  return Buffer.from(text, "latin1");
}

export function pdfMetadataReport(bytes: Uint8Array): {
  creator: string;
  producer: string;
  raw: string;
} {
  const raw = Buffer.from(bytes).toString("latin1");
  return {
    creator: literalValue(raw, "Creator"),
    producer: literalValue(raw, "Producer"),
    raw,
  };
}

function blankPdfLiteral(source: string, key: string): string {
  const pattern = new RegExp(`/${key}\\s*\\((?:\\\\.|[^\\\\)])*\\)`, "g");
  return source.replace(pattern, (match) => {
    const start = match.indexOf("(");
    const inner = match.slice(start + 1, -1);
    return `/${key} (${" ".repeat(inner.length)})`;
  });
}

function literalValue(source: string, key: string): string {
  const match = source.match(new RegExp(`/${key}\\s*\\(((?:\\\\.|[^\\\\)])*)\\)`));
  return (match?.[1] ?? "").replace(/\\([()\\])/g, "$1").trim();
}

class PdfWriter {
  private page: PDFPage;
  private y: number;

  constructor(
    private readonly doc: PDFDocument,
    private readonly body: PDFFont,
    private readonly bold: PDFFont,
  ) {
    this.page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.y = PAGE_HEIGHT - MARGIN;
  }

  heading(text: string) {
    this.gap(8);
    this.line(text, this.bold, 14);
    this.gap(4);
  }

  paragraph(text: string, color = INK) {
    const width = PAGE_WIDTH - MARGIN * 2;
    for (const paragraph of text.split(/\n+/)) {
      const words = paragraph.split(/\s+/).filter(Boolean);
      let line = "";
      for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (this.body.widthOfTextAtSize(next, 11) > width && line) {
          this.line(line, this.body, 11, color);
          line = word;
        } else {
          line = next;
        }
      }
      if (line) this.line(line, this.body, 11, color);
      this.gap(4);
    }
  }

  line(text: string, font: PDFFont, size: number, color = INK) {
    this.ensure(size + 4);
    this.page.drawText(text.slice(0, 200), {
      x: MARGIN,
      y: this.y,
      size,
      font,
      color,
    });
    this.y -= size + 4;
  }

  gap(amount: number) {
    this.y -= amount;
  }

  private ensure(needed: number) {
    if (this.y - needed >= MARGIN) return;
    this.page = this.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.y = PAGE_HEIGHT - MARGIN;
  }
}
