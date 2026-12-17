import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AddEssayForm } from "@/components/add-essay-form";
import { PageHeader } from "@/components/page-header";
import { submissionStatusLabel } from "@/lib/grading/text";
import { getAssignment } from "@/lib/stack/store";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return { title: "Stack" };
  const assignment = await getAssignment(id);
  return { title: assignment?.title ?? "Stack" };
}

export default async function AssignmentStackPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const assignment = await getAssignment(id);
  if (!assignment) notFound();

  return (
    <>
      <PageHeader
        title={assignment.title}
        lead={
          assignment.rubric
            ? `Reading with ${assignment.rubric.name}. Essays stay here until you sign them off.`
            : "This assignment doesn’t have a rubric yet, so Margin can’t mark an essay."
        }
      >
        <Link className="btn btn-quiet" href="/stack">
          All assignments
        </Link>
      </PageHeader>
      {assignment.prompt ? (
        <div className="margin-note" style={{ marginTop: 0, marginBottom: "1.2rem" }}>
          <p className="kicker">Prompt</p>
          <p className="reading">{assignment.prompt}</p>
        </div>
      ) : null}
      {assignment.essays.length === 0 ? (
        <p className="quiet">No essays yet.</p>
      ) : (
        <div className="shelf" style={{ marginBottom: "1.2rem" }}>
          {assignment.essays.map((essay) => (
            <article className="panel rubric-row" key={essay.id}>
              <div>
                <h2 style={{ margin: 0, fontFamily: "var(--serif)", fontWeight: 520 }}>
                  <Link href={`/stack/${assignment.id}/read/${essay.id}`}>
                    {essay.studentName}
                  </Link>
                </h2>
                <p className="rubric-meta">
                  <span className="badge">{submissionStatusLabel(essay.status)}</span>
                  <span>{essay.sourceType === "file" ? "From a file" : "Pasted"}</span>
                </p>
              </div>
              <Link className="btn" href={`/stack/${assignment.id}/read/${essay.id}`}>
                Open
              </Link>
            </article>
          ))}
        </div>
      )}
      <AddEssayForm assignmentId={assignment.id} />
    </>
  );
}
