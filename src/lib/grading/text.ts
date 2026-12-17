export function veilEssay(essay: string, studentName: string, enabled: boolean): string {
  if (!enabled) return essay;
  const name = studentName.trim();
  if (name.length < 2) return essay;
  let veiled = essay;
  const parts = [name, ...name.split(/\s+/).filter((part) => part.length >= 3)];
  const seen = new Set<string>();
  for (const part of parts.sort((a, b) => b.length - a.length)) {
    const key = part.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const pattern = new RegExp(part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    veiled = veiled.replace(pattern, "the student");
  }
  return veiled;
}

export function normalizeSpace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function quoteInText(text: string, quote: string): boolean {
  const needle = normalizeSpace(quote).toLowerCase();
  if (needle.length < 12) return false;
  return normalizeSpace(text).toLowerCase().includes(needle);
}

export type TextSpan = { text: string; marked: boolean };

export function splitForHighlight(text: string, quotes: string[]): TextSpan[] {
  const ranges: { start: number; end: number }[] = [];
  for (const quote of quotes) {
    const words = normalizeSpace(quote).split(" ").filter(Boolean);
    if (words.join(" ").length < 12) continue;
    const pattern = words
      .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("\\s+");
    const match = new RegExp(pattern, "i").exec(text);
    if (match && match.index >= 0) {
      ranges.push({ start: match.index, end: match.index + match[0].length });
    }
  }
  ranges.sort((a, b) => a.start - b.start || b.end - a.end);
  const parts: TextSpan[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start < cursor) continue;
    if (range.start > cursor)
      parts.push({ text: text.slice(cursor, range.start), marked: false });
    parts.push({ text: text.slice(range.start, range.end), marked: true });
    cursor = range.end;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), marked: false });
  if (parts.length === 0) parts.push({ text, marked: false });
  return parts;
}

export function confidenceLabel(confidence: number): string {
  if (confidence >= 0.8) return "Steady";
  if (confidence >= 0.55) return "Fairly sure";
  return "Unsure";
}

export function submissionStatusLabel(status: string): string {
  if (status === "signed") return "Signed off";
  if (status === "marked") return "Read";
  return "Waiting";
}
