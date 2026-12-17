import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/page-header";
import { RubricForm } from "@/components/rubric-form";
import { deleteRubricAction } from "@/app/(app)/rubrics/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { getRubric } from "@/lib/rubric/store";

export const metadata = { title: "Check the rubric" };

export default async function ConfirmRubricPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ stack?: string }>;
}) {
  const { id } = await params;
  const { stack } = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();
  const stackId = stack && z.uuid().safeParse(stack).success ? stack : undefined;
  const rubric = await getRubric(id);
  if (!rubric) notFound();
  if (rubric.status !== "draft") redirect(`/rubrics/${id}`);

  return (
    <>
      <PageHeader
        title="Does this match the rubric?"
        lead="Margin read the file and laid the criteria out below. Change anything that doesn’t sound like the rubric you use in class, then place it on the shelf."
      />
      <RubricForm
        intent="confirm"
        rubricId={rubric.id}
        initialName={rubric.name}
        initialAssignmentTitle={rubric.pendingAssignmentTitle ?? ""}
        initialCriteria={rubric.criteria}
        fileName={rubric.fileName}
        submitLabel={stackId ? "Use this rubric" : "Place on the shelf"}
        stackId={stackId}
      />
      <div style={{ marginTop: "0.8rem" }}>
        <ConfirmButton
          action={deleteRubricAction}
          id={rubric.id}
          label="Discard this reading"
          message="Discard this reading?"
          className="btn btn-quiet"
        />
      </div>
    </>
  );
}
