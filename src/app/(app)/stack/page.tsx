import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { PageHeader } from "@/components/page-header";
import { removeAssignmentAction } from "@/app/(app)/stack/actions";
import { listAssignments } from "@/lib/stack/store";

export const metadata = { title: "Stack" };

export default async function StackPage() {
  const assignments = await listAssignments();
  return (
    <>
      <PageHeader
        title="Stack"
        lead="Each assignment keeps its own pile of essays. Open one to read them against the rubric you chose."
      >
        <Link className="btn" href="/stack/new">
          New assignment
        </Link>
      </PageHeader>
      {assignments.length === 0 ? (
        <section className="panel">
          <h2>Nothing on the stack</h2>
          <p className="quiet">
            Start an assignment, choose a rubric from the shelf, and the essays can wait
            here.
          </p>
        </section>
      ) : (
        <div className="shelf">
          {assignments.map((assignment) => (
            <article className="panel rubric-row" key={assignment.id}>
              <div>
                <h2
                  style={{
                    margin: "0 0 0.3rem",
                    fontFamily: "var(--serif)",
                    fontWeight: 520,
                  }}
                >
                  <Link href={`/stack/${assignment.id}`}>{assignment.title}</Link>
                </h2>
                <p className="rubric-meta">
                  <span>{assignment.rubricName ?? "No rubric yet"}</span>
                  <span>
                    {assignment.waiting} waiting · {assignment.read} read ·{" "}
                    {assignment.signed} signed off
                  </span>
                </p>
              </div>
              <div className="row-actions">
                <Link className="btn" href={`/stack/${assignment.id}`}>
                  Open
                </Link>
                <ConfirmButton
                  action={removeAssignmentAction}
                  id={assignment.id}
                  label="Remove"
                  message="Remove this assignment and its essays?"
                  className="btn btn-danger"
                />
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
