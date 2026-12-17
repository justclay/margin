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
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(essayId).success) notFound();
  const review = await getReview(id, essayId);
  if (!review) notFound();
  const query = await searchParams;
  const essay = review.essay;
  const mime = essay.fileMime ?? "";
  const isImage =
    mime.startsWith("image/") && mime !== "image/heic" && mime !== "image/heif";
  const isPdf =
    mime === "application/pdf" || essay.fileName?.toLowerCase().endsWith(".pdf");
  const isHeic = mime === "image/heic" || mime === "image/heif";
  const transcript = essay.fairCopy ?? "";
  const flags = flagCount(transcript);

  return (
    <>
      <p className="kicker">
        <Link href={`/stacks/${id}`}>{review.stackTitle}</Link>
      </p>
      <PageHeader
        title={`Fair copy · ${essay.studentName}`}
        lead="The original stays on the left. Correct the transcription on the right, then approve it. First pass reads only the approved fair copy."
      />
      {query.error ? (
        <p className="banner" role="alert">
          {query.error}
        </p>
      ) : null}
      {query.saved ? <p className="saved-note">Saved.</p> : null}
      {!geminiConfigured() ? (
        <p className="banner">
          Turning a scan into a fair copy needs <code>GEMINI_API_KEY</code>. You can still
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

      <div className="fair-layout">
        <div className="scan-frame">
          {!essay.fileKey ? (
            <p className="quiet">No file is stored for this hand-in.</p>
          ) : isImage ? (
            // The file is a private upload served only to a signed-in session.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/submissions/${essayId}/file`}
              alt={`Scan for ${essay.studentName}`}
            />
          ) : isPdf ? (
            <iframe
              title={`Pages for ${essay.studentName}`}
              src={`/api/submissions/${essayId}/file`}
            />
          ) : isHeic ? (
            <p>
              Browsers usually can’t show a HEIC photo.{" "}
              <a href={`/api/submissions/${essayId}/file?download=1`}>
                Download the original
              </a>{" "}
              if you want to open it elsewhere. The transcription can still be typed here.
            </p>
          ) : (
            <p>
              <a href={`/api/submissions/${essayId}/file?download=1`}>
                Download the original file
              </a>
            </p>
          )}
        </div>
        <div>
          {essay.fileKey && geminiConfigured() ? (
            <form
              action={transcribeAction}
              className="page-actions"
              style={{ marginBottom: "0.8rem" }}
            >
              <input type="hidden" name="stackId" value={id} />
              <input type="hidden" name="essayId" value={essayId} />
              <button className="btn btn-quiet" type="submit">
                {transcript ? "Read the scan again" : "Make a fair copy"}
              </button>
            </form>
          ) : null}
          <FairCopyEditor stackId={id} essayId={essayId} initial={transcript} />
        </div>
      </div>
    </>
  );
}
