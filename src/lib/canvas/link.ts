export function nextLink(header: string | null | undefined): string | null {
  if (!header) return null;
  for (const part of header.split(",")) {
    const match = part.match(/<([^>]+)>\s*;\s*rel\s*=\s*"?next"?/i);
    if (match?.[1]) return match[1];
  }
  return null;
}

export async function collectPages<T>(input: {
  firstUrl: string;
  fetchPage: (url: string) => Promise<{ items: T[]; link: string | null }>;
  limit?: number;
}): Promise<T[]> {
  const items: T[] = [];
  let url: string | null = input.firstUrl;
  const seen = new Set<string>();
  const limit = input.limit ?? 50;
  let pages = 0;
  while (url && pages < limit) {
    if (seen.has(url)) break;
    seen.add(url);
    const page = await input.fetchPage(url);
    items.push(...page.items);
    url = page.link;
    pages += 1;
  }
  return items;
}
