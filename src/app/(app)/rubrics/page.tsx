import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { PageHeader } from "@/components/page-header";
import { deleteRubricAction, duplicateRubricAction } from "@/app/(app)/rubrics/actions";
import { formatPoints, sourceLabel } from "@/lib/format";
import { totalPoints } from "@/lib/rubric/schema";
import { listRubrics } from "@/lib/rubric/store";

export const metadata = { title: "Rubric Shelf" };

export default async function RubricShelfPage() {
  const rubrics = await listRubrics();
  const ready = rubrics.filter((rubric) => rubric.status === "ready");
  const drafts = rubrics.filter((rubric) => rubric.status === "draft");

  return (
    <>
      <PageHeader
        title="Rubric Shelf"
        lead="The rubrics you teach with, kept in one place. Totals are points."
      >
        <Link className="btn btn-quiet" href="/rubrics/new">
          Write a rubric
        </Link>
        <Link className="btn" href="/rubrics/upload">
          Upload a rubric
        </Link>
      </PageHeader>

      {drafts.length > 0 ? (
        <section>
          <h2 className="section-title">Needs a look</h2>
          <div className="shelf">
            {drafts.map((rubric) => (
              <article className="panel rubric-row" key={rubric.id}>
                <div>
                  <h3
                    style={{
                      margin: "0 0 0.25rem",
                      fontFamily: "var(--serif)",
                      fontWeight: 520,
                    }}
                  >
                    {rubric.name}
                  </h3>
                  <p className="rubric-meta">
                    <span className="badge">Needs a look</span>
                    <span>{formatPoints(totalPoints(rubric.criteria))} points</span>
                  </p>
                </div>
                <div className="row-actions">
                  <Link className="btn" href={`/rubrics/${rubric.id}/confirm`}>
                    Open the reading
                  </Link>
                  <ConfirmButton
                    action={deleteRubricAction}
                    id={rubric.id}
                    label="Discard"
                    message="Discard this reading?"
                    className="btn btn-quiet"
                  />
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <section>
        {drafts.length > 0 ? <h2 className="section-title">On the shelf</h2> : null}
        {ready.length === 0 ? (
          <p className="page-lead">
            The shelf is empty. Write a rubric, or upload one you already use.
          </p>
        ) : (
          <div className="shelf">
            {ready.map((rubric) => (
              <article className="panel rubric-row" key={rubric.id}>
                <div>
                  <h3
                    style={{
                      margin: "0 0 0.3rem",
                      fontFamily: "var(--serif)",
                      fontSize: "1.35rem",
                      fontWeight: 520,
                    }}
                  >
                    <Link href={`/rubrics/${rubric.id}`}>{rubric.name}</Link>
                  </h3>
                  <p className="rubric-meta">
                    <span className="badge">{sourceLabel(rubric.source)}</span>
                    <span>
                      {formatPoints(totalPoints(rubric.criteria))} points ·{" "}
                      {rubric.criteria.length}{" "}
                      {rubric.criteria.length === 1 ? "criterion" : "criteria"}
                    </span>
                  </p>
                </div>
                <div className="row-actions">
                  <Link className="btn btn-quiet" href={`/rubrics/${rubric.id}`}>
                    Open
                  </Link>
                  <form action={duplicateRubricAction}>
                    <input type="hidden" name="id" value={rubric.id} />
                    <button className="btn btn-quiet" type="submit">
                      Duplicate
                    </button>
                  </form>
                  {rubric.isLocked ? null : (
                    <ConfirmButton
                      action={deleteRubricAction}
                      id={rubric.id}
                      label="Remove"
                      message="Remove this rubric from the shelf?"
                      className="btn btn-danger"
                    />
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
