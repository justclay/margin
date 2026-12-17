import { formatPoints } from "@/lib/format";
import type { CriterionDraft } from "@/lib/rubric/types";
import { totalPoints } from "@/lib/rubric/schema";

export function RubricTable({ criteria }: { criteria: CriterionDraft[] }) {
  return (
    <div className="table-wrap">
      <table>
        <caption
          className="hint"
          style={{ captionSide: "bottom", textAlign: "left", padding: "0.7rem 0.2rem 0" }}
        >
          {formatPoints(totalPoints(criteria))} points in all
        </caption>
        <thead>
          <tr>
            <th scope="col">Criterion</th>
            <th scope="col">Points</th>
            <th scope="col">What each score means</th>
          </tr>
        </thead>
        <tbody>
          {criteria.map((criterion) => (
            <tr key={criterion.id ?? criterion.name}>
              <th scope="row">{criterion.name}</th>
              <td>{formatPoints(criterion.points)}</td>
              <td>
                <ul className="levels">
                  {criterion.levels.map((level) => (
                    <li key={`${level.label}-${level.points}`}>
                      <span className="level-score">{formatPoints(level.points)}</span>
                      {level.label ? (
                        <span className="level-label">{level.label}.</span>
                      ) : null}{" "}
                      <span className="reading">{level.description}</span>
                    </li>
                  ))}
                </ul>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
