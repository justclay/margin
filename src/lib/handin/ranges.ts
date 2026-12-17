export type PageRange = {
  start: number;
  end: number;
  name: string;
  label: string;
};

export function parsePagePlan(
  input: string,
  pageCount: number,
):
  { ok: true; ranges: PageRange[]; unassigned: number[] } | { ok: false; error: string } {
  if (!Number.isInteger(pageCount) || pageCount < 1) {
    return { ok: false, error: "That PDF has no pages to split." };
  }
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return {
      ok: false,
      error: "Add a line for each student, such as 1-2: Maya Lin.",
    };
  }

  const ranges: PageRange[] = [];
  for (const line of lines) {
    const match = line.match(/^(\d+)\s*(?:(?:-|–|—|to)\s*(\d+))?\s*:\s*(.+)$/i);
    if (!match) {
      return {
        ok: false,
        error: `“${line}” needs a page range and a name, such as 1-2: Maya Lin.`,
      };
    }
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    const name = (match[3] ?? "").trim().replace(/\s+/g, " ");
    if (!name) return { ok: false, error: "Each page range needs a student name." };
    if (name.length > 200) {
      return { ok: false, error: "A student name needs to be 200 characters or fewer." };
    }
    if (start < 1 || end < 1 || start > pageCount || end > pageCount) {
      return {
        ok: false,
        error: `Pages must be between 1 and ${pageCount}.`,
      };
    }
    if (end < start) {
      return { ok: false, error: `In “${line}”, the last page comes before the first.` };
    }
    ranges.push({
      start,
      end,
      name,
      label: start === end ? String(start) : `${start}-${end}`,
    });
  }

  const seen = new Set<number>();
  for (const range of ranges) {
    for (let page = range.start; page <= range.end; page += 1) {
      if (seen.has(page)) {
        return { ok: false, error: `Page ${page} is in more than one range.` };
      }
      seen.add(page);
    }
  }
  const unassigned: number[] = [];
  for (let page = 1; page <= pageCount; page += 1) {
    if (!seen.has(page)) unassigned.push(page);
  }
  return { ok: true, ranges, unassigned };
}

export function formatPageList(pages: number[]): string {
  if (pages.length === 0) return "";
  const groups: string[] = [];
  let start = pages[0] ?? 0;
  let previous = start;
  for (const page of pages.slice(1)) {
    if (page === previous + 1) {
      previous = page;
      continue;
    }
    groups.push(start === previous ? String(start) : `${start}–${previous}`);
    start = page;
    previous = page;
  }
  groups.push(start === previous ? String(start) : `${start}–${previous}`);
  return groups.join(", ");
}
