import { PageHeader } from "@/components/page-header";
import { UploadForm } from "@/components/upload-form";

export const metadata = { title: "Upload a rubric" };

export default function UploadRubricPage() {
  return (
    <>
      <PageHeader
        title="Upload a rubric"
        lead="A PDF, a Word file, a plain text file, or a photo of a paper rubric. Margin reads it, then waits for you to check the criteria before anything is placed on the shelf."
      />
      <UploadForm hasGemini={Boolean(process.env.GEMINI_API_KEY?.trim())} />
    </>
  );
}
