import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import {
  retryFailedReturnsAction,
  saveReturnPdfAction,
} from "@/app/(app)/stacks/actions";
import { PageHeader } from "@/components/page-header";
import { formatPoints } from "@/lib/format";
import {
  loadReturnSheet,
  postingPolicyNote,
  returnStatusLabel,
} from "@/lib/return/payload";

export const metadata = { title: "Return to Canvas" };

export default async function ReturnSheetPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const sheet = await loadReturnSheet(id);
  if (!sheet) notFound();
  const query = await searchParams;
  const signedOff = sheet.rows.filter((row) => row.signedOff);
  if (signedOff.length === 0) {
    return (
      <>
        <p className="kicker">
          <Link href={`/stacks/${id}`}>{sheet.title}</Link>
        </p>
        <PageHeader title="Return to Canvas" />
        <p className="quiet">Sign off at least one essay before returning marks.</p>
      </>
    );
  }

  return (
    <>
      <p className="kicker">
        <Link href={`/stacks/${id}`}>{sheet.title}</Link>
      </p>
      <PageHeader
        title="Return to Canvas"
        lead="Only signed-off essays go back. The Chrome extension writes them into SpeedGrader with your Canvas session."
      />
      {query.notice ? <p className="saved-note">{query.notice}</p> : null}
      {sheet.canvasAssignmentId ? (
        <p className="note">{postingPolicyNote(sheet)}</p>
      ) : (
        <p className="note">
          This stack is not linked to a Canvas assignment. Use Take home for gradebook
          files and feedback PDFs, or pull the assignment from Canvas first.
        </p>
      )}
      <p className="quiet">
        {sheet.unsignedLeftOut === 1
          ? "1 unsigned essay left out"
          : `${sheet.unsignedLeftOut} unsigned essays left out`}
        {sheet.canvasDomain ? ` · ${sheet.canvasDomain}` : ""}
      </p>

      <form action={saveReturnPdfAction} className="panel" style={{ marginTop: "1rem" }}>
        <input type="hidden" name="stackId" value={id} />
        <label className="check-row">
          <input
            type="checkbox"
            name="includePdf"
            defaultChecked={signedOff.some((row) => row.includePdf)}
          />
          <span>
            Attach an unbranded feedback PDF to each SpeedGrader comment. The file is
            uploaded to Canvas. Margin does not put a link in the comment.
          </span>
        </label>
        <button className="btn btn-quiet" type="submit">
          Save PDF choice
        </button>
      </form>

      <div className="table-wrap" style={{ marginTop: "1rem" }}>
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Grade</th>
              <th>Comment</th>
              <th>Rubric rows</th>
              <th>PDF</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {signedOff.map((row) => (
              <tr key={row.submissionId}>
                <td>
                  {row.studentName}
                  {!row.returnable && row.skipReason ? (
                    <div className="quiet">{row.skipReason}</div>
                  ) : null}
                </td>
                <td>{row.postedGrade == null ? "—" : formatPoints(row.postedGrade)}</td>
                <td>{preview(row.commentPreview)}</td>
                <td>
                  {row.rubricRows.map((line) => (
                    <div key={line.name}>
                      {line.name}: {line.points == null ? "—" : formatPoints(line.points)}
                    </div>
                  ))}
                </td>
                <td>{row.includePdf ? "Yes" : "No"}</td>
                <td>
                  <span className="badge">
                    {row.returnable ? returnStatusLabel(row.returnStatus) : "Left out"}
                  </span>
                  {row.returnError ? (
                    <div className="quiet">{row.returnError}</div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sheet.failedCount > 0 ? (
        <form action={retryFailedReturnsAction} style={{ marginTop: "1rem" }}>
          <input type="hidden" name="stackId" value={id} />
          <button className="btn" type="submit">
            Retry failed
          </button>
          <p className="hint">
            Already returned students stay as they are. Only the failed essays go back
            into the queue.
          </p>
        </form>
      ) : null}

      {sheet.canvasAssignmentId ? (
        <p className="note" style={{ marginTop: "1.2rem" }}>
          Open the Canvas assignment, then use Return to Canvas in the Margin drawer. The
          extension paces the writes and reports each student back here.
        </p>
      ) : null}
    </>
  );
}

function preview(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "No overall comment";
  return clean.length > 140 ? `${clean.slice(0, 137)}…` : clean;
}
