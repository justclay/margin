"use client";

import { useState, useTransition } from "react";
import { formatPoints } from "@/lib/format";
import { LEVEL_PLACEHOLDER, formatLevels, parseLevels } from "@/lib/rubric/levels";
import type { CriterionDraft, RubricPayload } from "@/lib/rubric/types";
import {
  confirmRubricAction,
  createRubricAction,
  updateRubricAction,
} from "@/app/(app)/rubrics/actions";

type Row = {
  key: string;
  id?: string;
  name: string;
  points: string;
  weight: number | null;
  levelText: string;
};

function blankRow(): Row {
  return {
    key: crypto.randomUUID(),
    name: "",
    points: "4",
    weight: null,
    levelText: "",
  };
}

function toRows(criteria: CriterionDraft[]): Row[] {
  if (criteria.length === 0) return [blankRow()];
  return criteria.map((criterion) => ({
    key: criterion.id ?? crypto.randomUUID(),
    id: criterion.id,
    name: criterion.name,
    points: formatPoints(criterion.points),
    weight: criterion.weight,
    levelText: formatLevels(criterion.levels),
  }));
}

export function RubricForm({
  intent,
  rubricId,
  initialName,
  initialAssignmentTitle = "",
  initialCriteria,
  fileName,
  submitLabel,
  stackId,
}: {
  intent: "create" | "edit" | "confirm";
  rubricId?: string;
  initialName: string;
  initialAssignmentTitle?: string;
  initialCriteria: CriterionDraft[];
  fileName?: string | null;
  submitLabel: string;
  stackId?: string;
}) {
  const [name, setName] = useState(initialName);
  const [assignmentTitle, setAssignmentTitle] = useState(initialAssignmentTitle);
  const [rows, setRows] = useState<Row[]>(() => toRows(initialCriteria));
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const total = rows.reduce((sum, row) => sum + (Number(row.points) || 0), 0);

  function update(key: string, patch: Partial<Row>) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }

  function move(index: number, direction: -1 | 1) {
    const next = index + direction;
    if (next < 0 || next >= rows.length) return;
    const copy = rows.slice();
    const [item] = copy.splice(index, 1);
    if (!item) return;
    copy.splice(next, 0, item);
    setRows(copy);
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload: RubricPayload = {
      id: rubricId,
      name,
      assignmentTitle,
      stackId,
      criteria: rows.map((row) => ({
        id: row.id,
        name: row.name,
        points: Number(row.points),
        weight: row.weight,
        levels: parseLevels(row.levelText),
      })),
    };
    startTransition(async () => {
      const action =
        intent === "create"
          ? createRubricAction
          : intent === "confirm"
            ? confirmRubricAction
            : updateRubricAction;
      const result = await action(payload);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form onSubmit={onSubmit}>
      {fileName ? (
        <p className="quiet">
          Read from <strong>{fileName}</strong>
        </p>
      ) : null}
      {error ? (
        <p className="banner" role="alert">
          {error}
        </p>
      ) : null}
      <label className="field">
        <span>Rubric name</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          maxLength={160}
        />
      </label>
      {intent === "confirm" && stackId ? (
        <p className="quiet">This rubric will be used for the stack you just started.</p>
      ) : null}
      {intent === "confirm" && !stackId ? (
        <label className="field">
          <span>Assignment, if this rubric belongs to one</span>
          <input
            value={assignmentTitle}
            onChange={(event) => setAssignmentTitle(event.target.value)}
            maxLength={180}
            placeholder="Optional"
          />
        </label>
      ) : null}
      <div className="table-wrap">
        <table>
          <caption
            className="hint"
            style={{
              captionSide: "bottom",
              textAlign: "left",
              padding: "0.7rem 0.2rem 0",
            }}
          >
            {formatPoints(total)} points in all
          </caption>
          <thead>
            <tr>
              <th scope="col">Criterion</th>
              <th scope="col">Points</th>
              <th scope="col">What each score means</th>
              <th scope="col">
                <span className="hint">Order</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const levels = parseLevels(row.levelText);
              const top = levels.reduce((max, level) => Math.max(max, level.points), 0);
              const points = Number(row.points);
              const mismatch =
                levels.length > 0 &&
                top > 0 &&
                Number.isFinite(points) &&
                Math.abs(top - points) > 0.001;
              return (
                <tr key={row.key}>
                  <td>
                    <input
                      aria-label={`Criterion ${index + 1} name`}
                      value={row.name}
                      onChange={(event) => update(row.key, { name: event.target.value })}
                    />
                  </td>
                  <td>
                    <input
                      className="points-input"
                      aria-label={`Criterion ${index + 1} points`}
                      inputMode="decimal"
                      value={row.points}
                      onChange={(event) =>
                        update(row.key, { points: event.target.value })
                      }
                    />
                  </td>
                  <td>
                    <textarea
                      className="level-input"
                      aria-label={`Criterion ${index + 1} level descriptions`}
                      value={row.levelText}
                      placeholder={LEVEL_PLACEHOLDER}
                      onChange={(event) =>
                        update(row.key, { levelText: event.target.value })
                      }
                    />
                    {mismatch ? (
                      <p className="hint">
                        The top level is {formatPoints(top)}, and this row is set to{" "}
                        {formatPoints(points)}.
                      </p>
                    ) : null}
                  </td>
                  <td>
                    <div className="order-buttons">
                      <button
                        className="btn btn-quiet"
                        type="button"
                        onClick={() => move(index, -1)}
                        disabled={index === 0}
                      >
                        Up
                      </button>
                      <button
                        className="btn btn-quiet"
                        type="button"
                        onClick={() => move(index, 1)}
                        disabled={index === rows.length - 1}
                      >
                        Down
                      </button>
                      <button
                        className="btn btn-danger"
                        type="button"
                        onClick={() =>
                          setRows((current) =>
                            current.filter((item) => item.key !== row.key),
                          )
                        }
                        disabled={rows.length === 1}
                      >
                        Remove
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="form-footer" style={{ marginTop: "0.9rem" }}>
        <button
          className="btn btn-quiet"
          type="button"
          onClick={() => setRows((current) => [...current, blankRow()])}
        >
          Add a criterion
        </button>
        <button className="btn" type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
