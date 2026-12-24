import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { transcribeAction } from "@/app/(app)/stacks/actions";
import { FairCopyEditor } from "@/components/fair-copy-editor";
import { PageHeader } from "@/components/page-header";
import { geminiConfigured } from "@/lib/env";
import { flagCount } from "@/lib/review/highlight";
import { getReview } from "@/lib/stack/store";

export const metadata = { title: "Fair copy check" };

export default async function FairCopyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; essayId: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { id, essayId } = await params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(essayId).success) {
    notFound();
  }
  const review = await getReview(id, essayId);
  if (!review) notFound();
  const query = await searchParams;
  const essay = review.essay;
  const mime = essay.fileMime ?? "";
  const isImage =
    mime.startsWith("image/") && mime !== "image/heic" && mime !== "image/heif";
  const isPdf =
    mime === "application/pdf" || essay.fileName?.toLowerCase().endsWith(".pdf");
  const transcript = essay.fairCopy ?? "";
  const flags = flagCount(transcript);
  const kind = !essay.fileKey ? "none" : isImage ? "image" : isPdf ? "pdf" : "file";

  return (
    <>
      <p className="kicker">
        <Link href="/">Desk</Link>
        {" · "}
        <Link href={`/stacks/${id}`}>{review.stackTitle}</Link>
      </p>
      <PageHeader
        title={`Fair copy · ${essay.studentName}`}
        lead="The original stays on the left. Correct the transcription on the right, then confirm it. First pass reads only the approved Fair copy."
      />
      {query.error ? (
        <p className="banner" role="alert">
          {query.error}
        </p>
      ) : null}
      {query.saved ? <p className="saved-note">Saved.</p> : null}
      {!geminiConfigured() ? (
        <p className="banner">
          Turning a scan into a Fair copy needs <code>GEMINI_API_KEY</code>. You can still
          type the transcription yourself.
        </p>
      ) : null}
      {essay.intakeNote ? <p className="note">{essay.intakeNote}</p> : null}
      {flags > 0 ? (
        <p className="quiet">
          {flags === 1 ? "1 flagged spot" : `${flags} flagged spots`} in the
          transcription.
        </p>
      ) : null}
      {essay.fileKey && geminiConfigured() ? (
        <form
          action={transcribeAction}
          className="page-actions"
          style={{ marginBottom: "0.8rem" }}
        >
          <input type="hidden" name="stackId" value={id} />
          <input type="hidden" name="essayId" value={essayId} />
          <button className="btn btn-quiet" type="submit">
            {transcript ? "Read the scan again" : "Make a Fair copy"}
          </button>
        </form>
      ) : null}
      <FairCopyEditor
        stackId={id}
        essayId={essayId}
        initial={transcript}
        studentName={essay.studentName}
        kind={kind}
      />
    </>
  );
}
