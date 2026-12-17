import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ConfirmButton } from "@/components/confirm-button";
import { EssayText } from "@/components/essay-text";
import { PageHeader } from "@/components/page-header";
import {
  addNoteAction,
  readEssayAction,
  removeEssayAction,
  saveMarkAction,
  signOffEssayAction,
} from "@/app/(app)/stack/actions";
import { formatPoints } from "@/lib/format";
import { confidenceLabel } from "@/lib/grading/text";
import { getReading } from "@/lib/stack/store";

function quotesOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ submissionId: string }>;
}) {
  const { submissionId } = await params;
  if (!z.uuid().safeParse(submissionId).success) return { title: "Essay" };
  const reading = await getReading(submissionId);
  return { title: reading?.submission.studentName ?? "Essay" };
}

export default async function ReadingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; submissionId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id, submissionId } = await params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(submissionId).success)
    notFound();
  const reading = await getReading(submissionId);
  if (!reading || reading.submission.assignmentId !== id) notFound();
  const query = await searchParams;
  const essay = reading.submission.essayText ?? "";
  const evidence = reading.marks.flatMap((mark) => quotesOf(mark.evidenceQuotes));
  const hasKey = Boolean(process.env.GEMINI_API_KEY?.trim());

  return (
    <>
      <PageHeader
        title={reading.submission.studentName}
        lead={`${reading.assignmentTitle}${reading.rubric ? ` · ${reading.rubric.name}` : ""}`}
      >
        <Link className="btn btn-quiet" href={`/stack/${id}`}>
          Back to the stack
        </Link>
      </PageHeader>
      {query.error ? (
        <p className="banner" role="alert">
          {query.error}
        </p>
      ) : null}
      <div className="button-row" style={{ marginBottom: "1rem" }}>
        <form action={readEssayAction}>
          <input type="hidden" name="id" value={reading.submission.id} />
          <button className="btn" type="submit" disabled={!reading.rubric || !hasKey}>
            {reading.marks.length > 0 ? "Read again" : "Read this essay"}
          </button>
        </form>
        {reading.marks.length > 0 ? (
          <form action={signOffEssayAction}>
            <input type="hidden" name="id" value={reading.submission.id} />
            <button className="btn btn-quiet" type="submit">
              Sign off the essay
            </button>
          </form>
        ) : null}
        <ConfirmButton
          action={removeEssayAction}
          id={reading.submission.id}
          label="Remove"
          message="Remove this essay from the stack?"
          className="btn btn-danger"
        />
      </div>
      {!hasKey && reading.marks.length === 0 ? (
        <p className="quiet">
          Margin has no reading key yet, so it can’t mark this essay. You can still leave
          notes. Whoever keeps the server can add GEMINI_API_KEY.
        </p>
      ) : null}
      <div className="reading-layout">
        <article className="essay-sheet">
          <EssayText text={essay} quotes={evidence} />
          {reading.notes.length > 0 ? (
            <div className="notes">
              <h2 className="section-title">In the margin</h2>
              {reading.notes.map((note) => (
                <div className="margin-note" key={note.id}>
                  <p className="kicker">
                    {note.author === "ai" ? "From the reading" : "Yours"}
                  </p>
                  {note.anchoredPassage ? (
                    <p>
                      <mark>{note.anchoredPassage}</mark>
                    </p>
                  ) : null}
                  <p className="reading">{note.text}</p>
                </div>
              ))}
            </div>
          ) : null}
          <form action={addNoteAction} className="note-form">
            <h2 className="section-title">Leave a note</h2>
            <input type="hidden" name="submissionId" value={reading.submission.id} />
            <label className="field">
              <span>A passage, if the note belongs to one</span>
              <input name="anchoredPassage" maxLength={500} />
            </label>
            <label className="field">
              <span>Criterion</span>
              <select name="criterionId" defaultValue="">
                <option value="">The essay as a whole</option>
                {reading.rubric?.criteria.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Note</span>
              <textarea name="text" rows={3} required />
            </label>
            <button className="btn" type="submit">
              Save the note
            </button>
          </form>
        </article>
        <aside className="mark-column">
          {reading.rubric?.criteria.map((line) => {
            const mark = reading.marks.find((row) => row.criterionId === line.id);
            const evidenceQuotes = quotesOf(mark?.evidenceQuotes);
            return (
              <section className="panel mark-card" key={line.id}>
                <p className="kicker">{formatPoints(line.points)} points</p>
                <h2>{line.name}</h2>
                {mark ? (
                  <>
                    <p className="quiet">
                      Reading mark {formatPoints(Number(mark.aiMark ?? 0))} ·{" "}
                      {confidenceLabel(Number(mark.confidence ?? 0))}
                    </p>
                    {evidenceQuotes.length > 0 ? (
                      <ul className="levels">
                        {evidenceQuotes.map((quote) => (
                          <li key={quote}>
                            <mark>{quote}</mark>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="hint">No passage was kept for this line.</p>
                    )}
                    <form action={saveMarkAction}>
                      <input type="hidden" name="gradeId" value={mark.id} />
                      <input
                        type="hidden"
                        name="submissionId"
                        value={reading.submission.id}
                      />
                      <label className="field">
                        <span>Your mark</span>
                        <input
                          name="finalMark"
                          inputMode="decimal"
                          defaultValue={formatPoints(
                            Number(mark.finalMark ?? mark.aiMark ?? 0),
                          )}
                        />
                      </label>
                      <label className="check-row">
                        <input
                          type="checkbox"
                          name="signedOff"
                          defaultChecked={mark.signedOff}
                        />
                        <span>Signed off</span>
                      </label>
                      <button className="btn btn-quiet" type="submit">
                        Save this line
                      </button>
                    </form>
                  </>
                ) : (
                  <p className="quiet">Not read yet.</p>
                )}
              </section>
            );
          })}
        </aside>
      </div>
    </>
  );
}
