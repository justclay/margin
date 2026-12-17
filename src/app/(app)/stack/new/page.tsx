import { PageHeader } from "@/components/page-header";
import { createAssignmentAction } from "@/app/(app)/stack/actions";
import { listRubrics } from "@/lib/rubric/store";

export const metadata = { title: "New assignment" };

export default async function NewAssignmentPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const rubrics = (await listRubrics()).filter((rubric) => rubric.status === "ready");
  return (
    <>
      <PageHeader
        title="New assignment"
        lead="Name the writing, paste the prompt if you have one, and choose the rubric Margin should read with."
      />
      {params.error ? (
        <p className="banner" role="alert">
          {params.error}
        </p>
      ) : null}
      <form action={createAssignmentAction} className="narrow">
        <label className="field">
          <span>Title</span>
          <input name="title" required maxLength={200} />
        </label>
        <label className="field">
          <span>Prompt</span>
          <textarea
            name="prompt"
            rows={5}
            placeholder="Optional. Margin can see it while reading."
          />
        </label>
        <label className="field">
          <span>Rubric</span>
          <select name="rubricId" required defaultValue="">
            <option value="" disabled>
              Choose from the shelf
            </option>
            {rubrics.map((rubric) => (
              <option key={rubric.id} value={rubric.id}>
                {rubric.name}
              </option>
            ))}
          </select>
        </label>
        <button className="btn" type="submit">
          Open the stack
        </button>
      </form>
    </>
  );
}
