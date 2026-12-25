export type EssayPiece = { text: string; marked: boolean; ids: string[] };
export type QuoteSpan = { start: number; end: number; id?: string };

export function highlightEssay(essay: string, quotes: string[]): EssayPiece[] {
  return highlightAnchors(
    essay,
    quotes.map((quote, index) => ({ id: `quote-${index}`, quote })),
  );
}

export function highlightAnchors(
  essay: string,
  anchors: { id: string; quote: string }[],
): EssayPiece[] {
  const ranges: QuoteSpan[] = [];
  for (const anchor of anchors) {
    const found = locateQuote(essay, anchor.quote);
    if (found) ranges.push({ ...found, id: anchor.id });
  }
  ranges.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: { start: number; end: number; ids: string[] }[] = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (!last || range.start > last.end) {
      merged.push({
        start: range.start,
        end: range.end,
        ids: range.id ? [range.id] : [],
      });
    } else {
      last.end = Math.max(last.end, range.end);
      if (range.id && !last.ids.includes(range.id)) last.ids.push(range.id);
    }
  }
  const pieces: EssayPiece[] = [];
  let cursor = 0;
  for (const range of merged) {
    if (range.start > cursor) {
      pieces.push({
        text: essay.slice(cursor, range.start),
        marked: false,
        ids: [],
      });
    }
    pieces.push({
      text: essay.slice(range.start, range.end),
      marked: true,
      ids: range.ids,
    });
    cursor = range.end;
  }
  if (cursor < essay.length || pieces.length === 0) {
    pieces.push({ text: essay.slice(cursor), marked: false, ids: [] });
  }
  return pieces.filter((piece) => piece.text.length > 0);
}

export function locateQuote(essay: string, quote: string): QuoteSpan | null {
  const trimmed = quote.trim();
  if (trimmed.length < 2) return null;
  const exact = essay.indexOf(trimmed);
  if (exact >= 0) return { start: exact, end: exact + trimmed.length };
  const pattern = trimmed.split(/\s+/).map(escapeRegExp).join("\\s+");
  try {
    const match = new RegExp(pattern, "i").exec(essay);
    if (!match || match.index == null) return null;
    return { start: match.index, end: match.index + match[0].length };
  } catch {
    return null;
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function splitFlags(text: string): { text: string; flagged: boolean }[] {
  const pattern = /\[(?:illegible|unclear:[^\]]*)\]/gi;
  const pieces: { text: string; flagged: boolean }[] = [];
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > cursor) pieces.push({ text: text.slice(cursor, start), flagged: false });
    pieces.push({ text: match[0] ?? "", flagged: true });
    cursor = start + (match[0]?.length ?? 0);
  }
  if (cursor < text.length || pieces.length === 0) {
    pieces.push({ text: text.slice(cursor), flagged: false });
  }
  return pieces.filter((piece) => piece.text.length > 0);
}

export function flagCount(text: string): number {
  return splitFlags(text).filter((piece) => piece.flagged).length;
}
