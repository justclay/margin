import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { attachRubricAction } from "@/app/(app)/stacks/actions";
import { BrightSpots } from "@/components/bright-spots";
import { FirstPassButton } from "@/components/first-pass-button";
import { HandInForm } from "@/components/hand-in-form";
import { PageHeader } from "@/components/page-header";
import { PauseStackButton } from "@/components/pause-stack-button";
import { TakeHomePanel } from "@/components/take-home-panel";
import { RemoveEssay } from "@/components/remove-essay";
import { pullFlagLabel } from "@/lib/canvas/flags";
import { formatCost, formatWhen } from "@/lib/format";
import { geminiConfigured } from "@/lib/env";
import { loadBrightSpots } from "@/lib/review/desk";
import { stackIsFinished } from "@/lib/review/finish";
import { resumeBannerCopy, resumeEssayId } from "@/lib/review/pause";
import { listRubrics } from "@/lib/rubric/store";
import { getStack } from "@/lib/stack/store";
import { essayStatusLabel, stackStatusLabel } from "@/lib/stack/status";
import { voiceLength, voiceTone } from "@/lib/stack/voice";

export const metadata = { title: "Stack" };

export default async function StackDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const stack = await getStack(id);
  if (!stack) notFound();
  const query = await searchParams;
  const hasKey = geminiConfigured();
  const tone = voiceTone(stack.voiceTone);
  const length = voiceLength(stack.voiceLength);
  const shelf = stack.rubricId
    ? []
    : (await listRubrics())
        .filter((rubric) => rubric.status === "ready")
        .map((rubric) => ({ id: rubric.id, name: rubric.name }));
  const rail = stack.essays.map((essay) => ({
    id: essay.id,
    studentName: essay.studentName,
    status: essay.status,
    secondLook: essay.secondLook,
  }));
  const resumeId = resumeEssayId(rail, stack.pausedSubmissionId);
  const resumeCopy = resumeBannerCopy({
    stackTitle: stack.title,
    essays: rail,
    pausedSubmissionId: stack.pausedSubmissionId,
  });
  const finished = stackIsFinished(rail);
  const spots = finished || stack.signedOffCount > 0 ? await loadBrightSpots(id) : [];
  const pauseTarget =
    resumeId ??
    stack.essays.find((essay) => essay.status !== "signed_off")?.id ??
    stack.essays[0]?.id;

  return (
    <>
      <PageHeader title={stack.title} lead={stack.prompt ?? undefined}>
        <span className="badge">{stackStatusLabel(stack.status)}</span>
        {resumeId ? (
          <Link className="btn" href={`/stacks/${stack.id}/essays/${resumeId}`}>
            {stack.pausedSubmissionId ? "Pick up where you left off" : "Open Review"}
          </Link>
        ) : null}
        {pauseTarget ? (
          <PauseStackButton stackId={stack.id} essayId={pauseTarget} />
        ) : null}
        {finished ? (
          <Link className="btn btn-quiet" href={`/stacks/${stack.id}/finished`}>
            Stack finished
          </Link>
        ) : null}
        {stack.signedOffCount > 0 ? (
          <Link className="btn" href={`/stacks/${stack.id}/return`}>
            Return to Canvas
          </Link>
        ) : null}
      </PageHeader>
      {resumeCopy && resumeId ? (
        <p className="saved-note">
          {resumeCopy}{" "}
          <Link href={`/stacks/${stack.id}/essays/${resumeId}`}>
            Pick up where you left off
          </Link>
        </p>
      ) : null}
      {query.error ? (
        <p className="banner" role="alert">
          {query.error}
        </p>
      ) : null}
      {query.notice ? <p className="note">{query.notice}</p> : null}
      {!hasKey ? (
        <p className="banner">
          First pass and Fair copy need <code>GEMINI_API_KEY</code> on this server. You
          can still add hand-ins, check the text, and enter marks by hand.
        </p>
      ) : null}
      {stack.flaggedCount > 0 ? (
        <p className="banner" role="status">
          {stack.flaggedCount === 1
            ? "1 essay came in without a readable paper, or Canvas has a newer turn-in after sign off."
            : `${stack.flaggedCount} essays came in without a readable paper, or Canvas has a newer turn-in after sign off.`}
        </p>
      ) : null}
      <dl className="kv">
        {stack.canvasDomain ? (
          <>
            <dt>Canvas</dt>
            <dd>
              {stack.className ? `${stack.className} · ` : ""}
              {stack.canvasDomain}
              {stack.lastPulledAt ? ` · pulled ${formatWhen(stack.lastPulledAt)}` : ""}
            </dd>
          </>
        ) : null}
        <dt>Rubric</dt>
        <dd>
          {stack.rubricId && stack.rubricName ? (
            <Link href={`/rubrics/${stack.rubricId}`}>{stack.rubricName}</Link>
          ) : (
            "No rubric yet. Choose one from the shelf or upload a file."
          )}
        </dd>
        <dt>Voice</dt>
        <dd>
          {tone.label} · {length.label}
        </dd>
        <dt>Name veil</dt>
        <dd>{stack.nameVeil ? "On" : "Off"}</dd>
        <dt>Stack cost</dt>
        <dd>{formatCost(stack.cost)}</dd>
      </dl>

      {!stack.rubricId ? (
        <form action={attachRubricAction} className="panel" style={{ marginTop: "1rem" }}>
          <p className="kicker">Rubric</p>
          <h2>Choose a rubric</h2>
          <input type="hidden" name="stackId" value={stack.id} />
          <label className="field">
            <span>From the shelf</span>
            <select name="rubricId" defaultValue="" required>
              <option value="" disabled>
                Choose a rubric
              </option>
              {shelf.map((rubric) => (
                <option key={rubric.id} value={rubric.id}>
                  {rubric.name}
                </option>
              ))}
            </select>
          </label>
          <button className="btn" type="submit">
            Use this rubric
          </button>
        </form>
      ) : null}

      <div style={{ marginTop: "1.2rem" }}>
        <FirstPassButton
          stackId={stack.id}
          remaining={stack.readyCount}
          hasKey={hasKey && Boolean(stack.rubricId)}
        />
        {!stack.rubricId ? (
          <p className="hint">First pass waits until the stack has a rubric.</p>
        ) : stack.readyCount === 0 ? (
          <p className="hint">
            No essays are ready. A fair copy has to be approved first.
          </p>
        ) : (
          <p className="hint">
            {stack.readyCount === 1
              ? "1 essay is ready."
              : `${stack.readyCount} essays are ready.`}
          </p>
        )}
      </div>

      <h2 className="section-title">Essays</h2>
      {stack.essays.length === 0 ? (
        <p className="quiet">Nothing in this stack yet.</p>
      ) : (
        <div className="essay-list">
          {stack.essays.map((essay) => {
            const fairCopy =
              essay.status === "needs_fair_copy" ||
              essay.status === "fair_copy" ||
              essay.fairCopyState === "needed" ||
              essay.fairCopyState === "drafted" ||
              (essay.status === "unreadable" && essay.hasFile);
            return (
              <article key={essay.id} className="panel essay-row">
                <div>
                  <h3>
                    <Link href={`/stacks/${stack.id}/essays/${essay.id}`}>
                      {essay.studentName}
                    </Link>
                  </h3>
                  <p className="rubric-meta">
                    <span className="badge">
                      {essayStatusLabel(essay.status, essay.secondLook)}
                    </span>
                    {essay.pullFlag ? (
                      <span className="badge">{pullFlagLabel(essay.pullFlag)}</span>
                    ) : null}
                    {essay.pageLabel ? <span>Pages {essay.pageLabel}</span> : null}
                    <span>{formatCost(essay.cost)}</span>
                    {fairCopy ? (
                      <Link href={`/stacks/${stack.id}/essays/${essay.id}/fair-copy`}>
                        Fair copy check
                      </Link>
                    ) : null}
                  </p>
                  {essay.pullFlagDetail ? (
                    <p className="quiet">{essay.pullFlagDetail}</p>
                  ) : essay.intakeNote ? (
                    <p className="quiet">{essay.intakeNote}</p>
                  ) : null}
                  {essay.gradingError ? (
                    <p className="quiet">{essay.gradingError}</p>
                  ) : null}
                </div>
                <RemoveEssay stackId={stack.id} essayId={essay.id} />
              </article>
            );
          })}
        </div>
      )}

      <div style={{ marginTop: "1.2rem" }}>
        <HandInForm stackId={stack.id} />
      </div>
      <TakeHomePanel
        stackId={stack.id}
        essays={stack.essays.length}
        signedOff={stack.essays
          .filter((essay) => essay.status === "signed_off")
          .map((essay) => ({ id: essay.id, studentName: essay.studentName }))}
      />
      <BrightSpots spots={spots} />
    </>
  );
}
