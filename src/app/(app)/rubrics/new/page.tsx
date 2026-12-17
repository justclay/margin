import { PageHeader } from "@/components/page-header";
import { RubricForm } from "@/components/rubric-form";

export const metadata = { title: "Write a rubric" };

export default function NewRubricPage() {
  return (
    <>
      <PageHeader
        title="Write a rubric"
        lead="Name the lines you actually mark, and what each score means. You can change it later."
      />
      <RubricForm
        intent="create"
        initialName=""
        initialCriteria={[]}
        submitLabel="Place on the shelf"
      />
    </>
  );
}
