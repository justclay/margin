import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ConfirmButton } from "@/components/confirm-button";
import { PageHeader } from "@/components/page-header";
import { RubricForm } from "@/components/rubric-form";
import { RubricTable } from "@/components/rubric-table";
import { deleteRubricAction, duplicateRubricAction } from "@/app/(app)/rubrics/actions";
import { sourceLabel } from "@/lib/format";
import { getRubric } from "@/lib/rubric/store";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return { title: "Rubric" };
  const rubric = await getRubric(id);
  return { title: rubric?.name ?? "Rubric" };
}

export default async function RubricPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const rubric = await getRubric(id);
  if (!rubric) notFound();
  if (rubric.status === "draft") redirect(`/rubrics/${id}/confirm`);
  const query = await searchParams;

  return (
    <>
      <PageHeader
        title={rubric.name}
        lead={
          rubric.isLocked
            ? "This starter stays as it was written. Duplicate it if you want a copy you can change."
            : "Change the lines, the points, or what each score means."
        }
      >
        <span className="badge">{sourceLabel(rubric.source)}</span>
      </PageHeader>
      {query.saved ? <p className="saved-note">Saved.</p> : null}
      {rubric.isLocked ? (
        <>
          <div className="note">
            Written for grades 11 and 12 from the shape of the Utah writing expectations:
            a claim with evidence, a shape a reader can follow, analysis that explains the
            evidence, words chosen on purpose, and conventions that stay out of the way.
          </div>
          <RubricTable criteria={rubric.criteria} />
        </>
      ) : (
        <RubricForm
          intent="edit"
          rubricId={rubric.id}
          initialName={rubric.name}
          initialCriteria={rubric.criteria}
          fileName={rubric.fileName}
          submitLabel="Save changes"
        />
      )}
      <div className="button-row" style={{ marginTop: "1.1rem" }}>
        <form action={duplicateRubricAction}>
          <input type="hidden" name="id" value={rubric.id} />
          <button className="btn" type="submit">
            Duplicate
          </button>
        </form>
        {rubric.isLocked ? null : (
          <ConfirmButton
            action={deleteRubricAction}
            id={rubric.id}
            label="Remove from the shelf"
            message="Remove this rubric from the shelf?"
            className="btn btn-danger"
          />
        )}
        <Link className="btn btn-quiet" href="/rubrics">
          Back to the shelf
        </Link>
      </div>
    </>
  );
}
