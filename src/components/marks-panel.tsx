"use client";

import { useState } from "react";
import { saveMarksAction } from "@/app/(app)/stacks/actions";
import { formatPoints } from "@/lib/format";
import { roundPoints } from "@/lib/marks/sum";

export function MarksPanel({
  stackId,
  essayId,
  criteria,
  initial,
}: {
  stackId: string;
  essayId: string;
  criteria: {
    id: string;
    name: string;
    min: number;
    max: number;
    aiMark: number | null;
  }[];
  initial: Record<string, string>;
}) {
  const [values, setValues] = useState(initial);
  const entered = criteria.flatMap((line) => {
    const raw = values[line.id]?.trim() ?? "";
    if (!raw) return [];
    const amount = Number(raw);
    return Number.isFinite(amount) ? [amount] : [];
  });
  const total =
    entered.length > 0
      ? roundPoints(entered.reduce((sum, amount) => sum + amount, 0))
      : null;
  const max = roundPoints(criteria.reduce((sum, line) => sum + line.max, 0));

  return (
    <form action={saveMarksAction}>
      <input type="hidden" name="stackId" value={stackId} />
      <input type="hidden" name="essayId" value={essayId} />
      <ul className="mark-list">
        {criteria.map((line) => (
          <li key={line.id}>
            <label>
              <span>{line.name}</span>
              <span className="hint">
                {formatPoints(line.min)}–{formatPoints(line.max)}
                {line.aiMark != null ? ` · First pass ${formatPoints(line.aiMark)}` : ""}
              </span>
            </label>
            <input
              className="points-input"
              name={`mark:${line.id}`}
              inputMode="decimal"
              aria-label={`${line.name} mark`}
              value={values[line.id] ?? ""}
              onChange={(event) =>
                setValues((current) => ({ ...current, [line.id]: event.target.value }))
              }
            />
          </li>
        ))}
      </ul>
      <p className="total-line">
        {total == null
          ? `No marks yet · ${formatPoints(max)} possible`
          : `${formatPoints(total)} of ${formatPoints(max)}`}
      </p>
      <button className="btn" type="submit">
        Save marks
      </button>
    </form>
  );
}
