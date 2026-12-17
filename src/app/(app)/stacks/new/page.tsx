import { PageHeader } from "@/components/page-header";
import { NewStackForm } from "@/components/new-stack-form";
import { geminiConfigured } from "@/lib/env";
import { listRubrics } from "@/lib/rubric/store";
import { ensureSettings } from "@/lib/settings";

export const metadata = { title: "New Stack" };

export default async function NewStackPage() {
  const [rubrics, settings] = await Promise.all([listRubrics(), ensureSettings()]);
  const ready = rubrics
    .filter((rubric) => rubric.status === "ready")
    .map((rubric) => ({ id: rubric.id, name: rubric.name }));
  return (
    <>
      <PageHeader
        title="New Stack"
        lead="Name the assignment, choose how Margin should sound, and pick the rubric the marks will follow."
      />
      <NewStackForm
        rubrics={ready}
        hasGemini={geminiConfigured()}
        nameVeilDefault={settings.nameVeil}
      />
    </>
  );
}
