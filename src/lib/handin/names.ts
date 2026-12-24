const SKIP_NAMES = new Set(["__macosx", ".ds_store", "thumbs.db"]);
const STRIP_SUFFIX =
  /(?:[\s._-]+(?:essay|paper|draft|final|submission|handin|hand-in|scan|copy))+$/i;

export function shouldSkipZipEntry(name: string): boolean {
  const parts = name.split(/[/\\]/).filter(Boolean);
  if (parts.some((part) => SKIP_NAMES.has(part.toLowerCase()))) return true;
  const base = parts.at(-1) ?? "";
  if (!base || base.startsWith(".")) return true;
  return false;
}

export function studentNameFromFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? filename;
  const withoutExt = base.replace(/\.[^.]+$/, "");
  const spaced = withoutExt
    .replace(/[_]+/g, " ")
    .replace(/[-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const stripped = spaced.replace(STRIP_SUFFIX, "").trim();
  const name = stripped || spaced || "Student";
  return name.replace(/\b\w/g, (letter) => letter.toUpperCase()).slice(0, 200);
}

export function essayBasename(filename: string): string {
  return (filename.split(/[/\\]/).pop() ?? filename).slice(0, 240);
}
