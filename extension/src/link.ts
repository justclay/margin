export function nextLink(header: string | null | undefined): string | null {
  if (!header) return null;
  for (const part of header.split(",")) {
    const match = part.match(/<([^>]+)>\s*;\s*rel\s*=\s*"?next"?/i);
    if (match?.[1]) return match[1];
  }
  return null;
}
