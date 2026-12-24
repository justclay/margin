export type CsvHandInRow = {
  studentName: string;
  studentId: string | null;
  text: string;
};

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i] ?? "";
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === ",") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    if (char === "\r") continue;
    cell += char;
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((entry) => entry.some((value) => value.trim()));
}

export function parseHandInCsv(
  text: string,
): { ok: true; rows: CsvHandInRow[] } | { ok: false; error: string } {
  const table = parseCsv(text);
  if (table.length < 2) {
    return { ok: false, error: "The CSV needs a header row and at least one essay." };
  }
  const header = table[0]?.map((cell) => cell.trim().toLowerCase()) ?? [];
  const nameIdx = firstIndex(header, ["student name", "student", "name", "student_name"]);
  const idIdx = firstIndex(header, [
    "student id",
    "id",
    "sis user id",
    "student_id",
    "canvas user id",
  ]);
  const textIdx = firstIndex(header, [
    "essay",
    "text",
    "essay text",
    "body",
    "submission",
  ]);
  if (nameIdx < 0 || textIdx < 0) {
    return {
      ok: false,
      error: "The CSV needs a student name column and an essay text column.",
    };
  }
  const rows: CsvHandInRow[] = [];
  for (const line of table.slice(1)) {
    const studentName = (line[nameIdx] ?? "").trim().replace(/\s+/g, " ");
    const essay = (line[textIdx] ?? "").trim();
    if (!studentName && !essay) continue;
    if (!studentName) {
      return { ok: false, error: "Each CSV row needs a student name." };
    }
    rows.push({
      studentName: studentName.slice(0, 200),
      studentId: idIdx >= 0 ? (line[idIdx] ?? "").trim() || null : null,
      text: essay,
    });
  }
  if (rows.length === 0) {
    return { ok: false, error: "The CSV did not contain any essays." };
  }
  return { ok: true, rows };
}

export function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function toCsv(rows: string[][]): string {
  return `${rows.map((row) => row.map(csvEscape).join(",")).join("\n")}\n`;
}

function firstIndex(header: string[], names: string[]): number {
  for (const name of names) {
    const index = header.indexOf(name);
    if (index >= 0) return index;
  }
  return -1;
}
