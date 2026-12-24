const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function htmlToText(value: string): string {
  const withBreaks = value
    .replace(/\r\n/g, "\n")
    .replace(/<\s*br\s*\/?\s*>/gi, "\n")
    .replace(/<\/\s*(p|div|h[1-6]|li|tr|blockquote)\s*>/gi, "\n\n")
    .replace(/<\s*li[^>]*>/gi, "• ");
  const stripped = withBreaks.replace(/<[^>]+>/g, "");
  return decodeEntities(stripped)
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function looksLikeHtml(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

export function canvasText(value: string | null | undefined): string {
  if (!value) return "";
  return looksLikeHtml(value) ? htmlToText(value) : value.replace(/^\uFEFF/, "").trim();
}

function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    const named = ENTITIES[entity.toLowerCase()];
    if (named) return named;
    if (entity[0] === "#") {
      const hex = entity[1]?.toLowerCase() === "x";
      const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (Number.isFinite(code) && code > 0) return String.fromCodePoint(code);
    }
    return match;
  });
}

const GOOGLE_DOC =
  /https?:\/\/(?:docs|drive)\.google\.com\/(?:document\/d\/|open\?id=|file\/d\/)([a-zA-Z0-9_-]+)/i;

export function googleDocUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.match(GOOGLE_DOC);
  return match?.[0] ?? null;
}

export function googleDocExportUrl(url: string): string | null {
  const match = url.match(GOOGLE_DOC);
  if (!match?.[1]) return null;
  return `https://docs.google.com/document/d/${match[1]}/export?format=txt`;
}
