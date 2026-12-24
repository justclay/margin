import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import {
  addNoteAction,
  clearSignOffAction,
  gradeEssayAction,
  removeNoteAction,
  saveOverallAction,
  signOffAction,
  updateNoteAction,
} from "@/app/(app)/stacks/actions";
import { EssaySheet } from "@/components/essay-sheet";
import { MarksPanel } from "@/components/marks-panel";
import { PageHeader } from "@/components/page-header";
import { pullFlagLabel } from "@/lib/canvas/flags";
import { formatCost, formatPoints } from "@/lib/format";
import { geminiConfigured } from "@/lib/env";
import { pointBounds, sumFinalMarks } from "@/lib/marks/sum";
import { getReview } from "@/lib/stack/store";
import { essayStatusLabel } from "@/lib/stack/status";

export const metadata = { title: "Review" };

export default async function ReviewPage({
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
  const text = essay.essayText ?? "";
  const quotes = [
    ...review.marks.flatMap((mark) =>
      Array.isArray(mark.evidenceQuotes) ? mark.evidenceQuotes : [],
    ),
    ...review.notes.flatMap((note) =>
      note.anchoredPassage ? [note.anchoredPassage] : [],
    ),
  ];
  const criteria =
    review.rubric?.criteria.flatMap((line) => {
      if (!line.id) return [];
      const bounds = pointBounds(line);
      const mark = review.marks.find((row) => row.criterionId === line.id);
      return [
        {
          id: line.id,
          name: line.name,
          min: bounds.min,
          max: bounds.max,
          aiMark: mark?.aiMark ?? null,
          finalMark: mark?.finalMark ?? null,
        },
      ];
    }) ?? [];
  const total = sumFinalMarks(criteria.map((line) => ({ finalMark: line.finalMark })));
  const possible = criteria.reduce((sum, line) => sum + line.max, 0);
  const needsCopy =
    essay.status === "needs_fair_copy" ||
    essay.status === "fair_copy" ||
    essay.fairCopyState === "needed" ||
    essay.fairCopyState === "drafted";

  return (
    <>
      <p className="kicker">
        <Link href={`/stacks/${id}`}>{review.stackTitle}</Link>
      </p>
      <PageHeader title={essay.studentName}>
        <span className="badge">{essayStatusLabel(essay.status, essay.secondLook)}</span>
        {essay.pullFlag ? (
          <span className="badge">{pullFlagLabel(essay.pullFlag)}</span>
        ) : null}
      </PageHeader>
      {query.error ? (
        <p className="banner" role="alert">
          {query.error}
        </p>
      ) : null}
      {query.saved ? <p className="saved-note">Saved.</p> : null}
      {essay.pullFlagDetail ? <p className="banner">{essay.pullFlagDetail}</p> : null}
      {essay.secondLook && essay.status !== "signed_off" ? (
        <p className="note">
          Second look{essay.secondLookReason ? ` · ${essay.secondLookReason}` : ""}
        </p>
      ) : null}
      {essay.gradingError &&
      essay.status !== "graded" &&
      essay.status !== "signed_off" ? (
        <p className="banner">{essay.gradingError}</p>
      ) : null}
      <p className="quiet">
        {formatCost(review.cost)} on this essay
        {review.nameVeil ? " · Name veil is on" : ""}
        {total != null ? ` · ${formatPoints(total)} of ${formatPoints(possible)}` : ""}
      </p>

      <div className="review-layout">
        <div>
          {text ? (
            <EssaySheet text={text} quotes={quotes} />
          ) : (
            <section className="panel">
              <h2>No essay text yet</h2>
              <p className="quiet">
                {essay.intakeNote ??
                  "Margin did not invent text for this file. Open the fair copy check to transcribe it, or remove the hand-in."}
              </p>
              {needsCopy || essay.fileKey ? (
                <p>
                  <Link href={`/stacks/${id}/essays/${essayId}/fair-copy`}>
                    Fair copy check
                  </Link>
                </p>
              ) : null}
            </section>
          )}
          <form
            action={saveOverallAction}
            className="panel"
            style={{ marginTop: "0.9rem" }}
          >
            <input type="hidden" name="stackId" value={id} />
            <input type="hidden" name="essayId" value={essayId} />
            <label className="field">
              <span>Overall note</span>
              <textarea name="overall" rows={4} defaultValue={essay.overallNote ?? ""} />
            </label>
            <button className="btn btn-quiet" type="submit">
              Save overall note
            </button>
          </form>
        </div>
        <aside className="review-side">
          <section className="panel">
            <p className="kicker">Marks</p>
            {criteria.length === 0 ? (
              <p className="quiet">This stack needs a rubric before it has marks.</p>
            ) : (
              <MarksPanel
                stackId={id}
                essayId={essayId}
                criteria={criteria}
                initial={Object.fromEntries(
                  criteria.map((line) => [
                    line.id,
                    line.finalMark == null ? "" : formatPoints(line.finalMark),
                  ]),
                )}
              />
            )}
            <div className="page-actions" style={{ marginTop: "0.8rem" }}>
              {essay.status === "signed_off" ? (
                <form action={clearSignOffAction}>
                  <input type="hidden" name="stackId" value={id} />
                  <input type="hidden" name="essayId" value={essayId} />
                  <button className="btn btn-quiet" type="submit">
                    Clear sign off
                  </button>
                </form>
              ) : (
                <form action={signOffAction}>
                  <input type="hidden" name="stackId" value={id} />
                  <input type="hidden" name="essayId" value={essayId} />
                  <button className="btn" type="submit">
                    Sign off
                  </button>
                </form>
              )}
              {geminiConfigured() && text && !needsCopy ? (
                <form action={gradeEssayAction}>
                  <input type="hidden" name="stackId" value={id} />
                  <input type="hidden" name="essayId" value={essayId} />
                  <button className="btn btn-quiet" type="submit">
                    Run First pass again
                  </button>
                </form>
              ) : null}
            </div>
          </section>

          <section className="panel">
            <p className="kicker">Margin notes</p>
            {review.notes.length === 0 ? (
              <p className="quiet">No notes beside this essay yet.</p>
            ) : (
              <ul className="note-list">
                {review.notes.map((note) => (
                  <li key={note.id}>
                    {note.anchoredPassage ? (
                      <p className="reading note-passage">{note.anchoredPassage}</p>
                    ) : null}
                    <form action={updateNoteAction}>
                      <input type="hidden" name="stackId" value={id} />
                      <input type="hidden" name="essayId" value={essayId} />
                      <input type="hidden" name="noteId" value={note.id} />
                      <textarea
                        name="text"
                        rows={3}
                        defaultValue={note.text}
                        aria-label="Margin note"
                      />
                      <div className="page-actions">
                        <button className="btn btn-quiet" type="submit">
                          Save note
                        </button>
                        <span className="hint">
                          {note.author === "teacher" ? "You" : "Margin"}
                        </span>
                      </div>
                    </form>
                    <form action={removeNoteAction}>
                      <input type="hidden" name="stackId" value={id} />
                      <input type="hidden" name="essayId" value={essayId} />
                      <input type="hidden" name="noteId" value={note.id} />
                      <button className="btn btn-quiet" type="submit">
                        Remove note
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <form action={addNoteAction} style={{ marginTop: "0.8rem" }}>
              <input type="hidden" name="stackId" value={id} />
              <input type="hidden" name="essayId" value={essayId} />
              <label className="field">
                <span>Passage</span>
                <textarea
                  name="passage"
                  rows={2}
                  placeholder="Copy the sentence this note sits beside"
                />
              </label>
              <label className="field">
                <span>Note</span>
                <textarea name="text" rows={3} placeholder="A note in the margin" />
              </label>
              {criteria.length > 0 ? (
                <label className="field">
                  <span>Line, if it belongs to one</span>
                  <select name="criterionId" defaultValue="">
                    <option value="">Whole essay</option>
                    {criteria.map((line) => (
                      <option key={line.id} value={line.id}>
                        {line.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <button className="btn" type="submit">
                Add a margin note
              </button>
            </form>
          </section>
        </aside>
      </div>
    </>
  );
}
