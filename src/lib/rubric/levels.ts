import { formatPoints } from "@/lib/format";
import type { LevelDescription } from "@/lib/rubric/types";

export const LEVEL_PLACEHOLDER = `4 — Strong: what a full-mark paper does
3 — Capable: what a solid paper still needs
2 — Still forming: what is thin or missing
1 — Not yet: what is not there yet`;

export function formatLevels(levels: LevelDescription[]): string {
  return levels
    .map((level) => {
      const points = formatPoints(level.points);
      const description = level.description.trim();
      const label = level.label.trim();
      if (label && description) return `${points} — ${label}: ${description}`;
      if (label) return `${points} — ${label}:`;
      if (description) return `${points} — ${description}`;
      return "";
    })
    .filter(Boolean)
    .join("\n");
}

export function parseLevels(text: string): LevelDescription[] {
  const lines = text.split(/\n/);
  const levels: LevelDescription[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const head = line.match(/^(\d+(?:\.\d+)?)\s*[—–-]\s*(.*)$/);
    if (!head) {
      const previous = levels[levels.length - 1];
      if (previous) {
        previous.description = previous.description
          ? `${previous.description}\n${line}`
          : line;
      } else {
        levels.push({ label: "", points: 0, description: line });
      }
      continue;
    }
    const points = Number(head[1]);
    const rest = head[2] ?? "";
    const labeled = rest.match(/^([^:]{1,40}):\s*([\s\S]*)$/);
    if (labeled && labeled[1]?.trim()) {
      levels.push({
        label: labeled[1].trim(),
        points,
        description: (labeled[2] ?? "").trim(),
      });
    } else {
      levels.push({ label: "", points, description: rest.trim() });
    }
  }
  return levels;
}
