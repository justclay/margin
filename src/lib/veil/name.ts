import { locateQuote } from "@/lib/review/highlight";

export const STUDENT_PLACEHOLDER = "[Student]";

type Piece =
  { kind: "keep"; text: string } | { kind: "swap"; original: string; veiled: string };

export type VeilMap = {
  text: string;
  pieces: Piece[];
};

export function veilEssay(essay: string, studentName: string): string {
  return veilEssayMap(essay, studentName).text;
}

export function identityVeil(text: string): VeilMap {
  return { text, pieces: [{ kind: "keep", text }] };
}

export function veilEssayMap(essay: string, studentName: string): VeilMap {
  const name = tidyName(studentName);
  if (!name) return { text: essay, pieces: [{ kind: "keep", text: essay }] };
  const matches = findMatches(essay, name);
  const pieces: Piece[] = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.start > cursor) {
      pieces.push({ kind: "keep", text: essay.slice(cursor, match.start) });
    }
    pieces.push({
      kind: "swap",
      original: essay.slice(match.start, match.end),
      veiled: match.replacement,
    });
    cursor = match.end;
  }
  if (cursor < essay.length || pieces.length === 0) {
    pieces.push({ kind: "keep", text: essay.slice(cursor) });
  }
  return {
    text: pieces
      .map((piece) => (piece.kind === "keep" ? piece.text : piece.veiled))
      .join(""),
    pieces,
  };
}

export function restoreStudentName(text: string, studentName: string): string {
  const name = tidyName(studentName);
  if (!name) return text;
  return text.replaceAll(STUDENT_PLACEHOLDER, name);
}

export function quoteFromOriginal(
  original: string,
  veil: VeilMap,
  quote: string,
): string | null {
  const trimmed = quote.trim();
  if (trimmed.length < 2) return null;
  const loc = locateQuote(veil.text, trimmed);
  if (!loc) return null;
  const slice = mapSlice(original, veil.pieces, loc.start, loc.end);
  const check = slice?.trim();
  if (!check) return null;
  return locateQuote(original, check) ? slice : null;
}

function mapSlice(
  original: string,
  pieces: Piece[],
  start: number,
  end: number,
): string | null {
  let veiledAt = 0;
  let originalAt = 0;
  let originalStart = -1;
  let originalEnd = -1;
  for (const piece of pieces) {
    const veiled = piece.kind === "keep" ? piece.text : piece.veiled;
    const source = piece.kind === "keep" ? piece.text : piece.original;
    const veiledNext = veiledAt + veiled.length;
    const originalNext = originalAt + source.length;
    if (veiledNext > start && veiledAt < end) {
      const localStart = Math.max(start, veiledAt) - veiledAt;
      const localEnd = Math.min(end, veiledNext) - veiledAt;
      const from = piece.kind === "keep" ? originalAt + localStart : originalAt;
      const to = piece.kind === "keep" ? originalAt + localEnd : originalNext;
      if (originalStart < 0) originalStart = from;
      originalEnd = to;
    }
    veiledAt = veiledNext;
    originalAt = originalNext;
  }
  if (originalStart < 0 || originalEnd < originalStart) return null;
  return original.slice(originalStart, originalEnd);
}

function tidyName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

type Match = { start: number; end: number; replacement: string };

function findMatches(text: string, name: string): Match[] {
  const matches: Match[] = [];
  const header =
    /^([ \t]*(?:student(?:'s)?[ \t]+)?name[ \t]*[:\-–—][ \t]*)(\S.*?[^\s])?[ \t]*$/gim;
  for (const match of text.matchAll(header)) {
    const label = match[1] ?? "";
    const value = match[2] ?? "";
    if (!value) continue;
    const start = (match.index ?? 0) + label.length;
    matches.push({
      start,
      end: start + value.length,
      replacement: STUDENT_PLACEHOLDER,
    });
  }

  const byline = new RegExp(
    `^[ \\t]*by[ \\t]*[:\\-–—]?[ \\t]+(${escapeRegExp(name)})[ \\t]*$`,
    "gim",
  );
  for (const match of text.matchAll(byline)) {
    const value = match[1] ?? "";
    const full = match[0] ?? "";
    const at = full.toLowerCase().indexOf(value.toLowerCase());
    if (at < 0) continue;
    const start = (match.index ?? 0) + at;
    matches.push({ start, end: start + value.length, replacement: STUDENT_PLACEHOLDER });
  }

  for (const token of nameTokens(name)) {
    const re = new RegExp(
      `(?<![\\p{L}\\p{N}])${escapeRegExp(token)}(?:['’]s)?(?![\\p{L}\\p{N}])`,
      "giu",
    );
    for (const match of text.matchAll(re)) {
      const raw = match[0] ?? "";
      const possessive = /['’]s$/i.test(raw);
      matches.push({
        start: match.index ?? 0,
        end: (match.index ?? 0) + raw.length,
        replacement: possessive ? `${STUDENT_PLACEHOLDER}'s` : STUDENT_PLACEHOLDER,
      });
    }
  }

  const sorted = matches.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: Match[] = [];
  let cursor = -1;
  for (const match of sorted) {
    if (match.start < cursor || match.end <= match.start) continue;
    kept.push(match);
    cursor = match.end;
  }
  return kept;
}

function nameTokens(name: string): string[] {
  const parts = name
    .split(" ")
    .flatMap((part) => [part, ...part.split("-")])
    .map((part) => part.trim())
    .filter((part) => part.length >= 3);
  return [...new Set([name, ...parts])].sort((a, b) => b.length - a.length);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
