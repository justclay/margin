export const READING_SIZES = ["small", "standard", "large"] as const;
export const READING_FONTS = ["serif", "clear"] as const;

export type ReadingSize = (typeof READING_SIZES)[number];
export type ReadingFont = (typeof READING_FONTS)[number];

export type ComfortPrefs = {
  readingSize: ReadingSize;
  readingFont: ReadingFont;
  breakNudges: boolean;
};

export const DEFAULT_COMFORT: ComfortPrefs = {
  readingSize: "standard",
  readingFont: "serif",
  breakNudges: false,
};

export function parseReadingSize(value: string | null | undefined): ReadingSize {
  if (value === "small" || value === "large") return value;
  return "standard";
}

export function parseReadingFont(value: string | null | undefined): ReadingFont {
  if (value === "clear") return "clear";
  return "serif";
}

export function comfortFromSettings(row: {
  readingSize?: string | null;
  readingFont?: string | null;
  breakNudges?: boolean | null;
}): ComfortPrefs {
  return {
    readingSize: parseReadingSize(row.readingSize),
    readingFont: parseReadingFont(row.readingFont),
    breakNudges: Boolean(row.breakNudges),
  };
}

export function readingSizeLabel(size: ReadingSize): string {
  if (size === "small") return "Small";
  if (size === "large") return "Large";
  return "Standard";
}
