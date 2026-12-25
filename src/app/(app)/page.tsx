import Link from "next/link";
import { StackBoard } from "@/components/stack-board";
import { requireUser } from "@/lib/auth/current-user";
import {
  firstName,
  formatPoints,
  greetingForHour,
  hourInTimeZone,
  sourceLabel,
} from "@/lib/format";
import { resumeBannerCopy, resumeEssayId } from "@/lib/review/pause";
import { listRubrics } from "@/lib/rubric/store";
import { totalPoints } from "@/lib/rubric/schema";
import { getStack, listPausedStacks } from "@/lib/stack/store";

export const metadata = { title: "Desk" };

export default async function DeskPage() {
  const user = await requireUser();
  const rubrics = (await listRubrics()).filter((rubric) => rubric.status === "ready");
  const starter = rubrics.find((rubric) => rubric.source === "starter");
  const hour = hourInTimeZone(new Date(), "America/Denver");
  const paused = await listPausedStacks();
  const resumeCards = [];
  for (const item of paused) {
    const stack = await getStack(item.id);
    if (!stack) continue;
    const essays = stack.essays.map((essay) => ({
      id: essay.id,
      studentName: essay.studentName,
      status: essay.status,
      secondLook: essay.secondLook,
    }));
    const copy = resumeBannerCopy({
      stackTitle: stack.title,
      essays,
      pausedSubmissionId: item.pausedSubmissionId,
    });
    const essayId = resumeEssayId(essays, item.pausedSubmissionId);
    if (copy && essayId)
      resumeCards.push({ copy, href: `/stacks/${item.id}/essays/${essayId}` });
  }

  return (
    <>
      <p className="kicker">Desk</p>
      <h1 className="page-title">
        {greetingForHour(hour)}, {firstName(user.name)}
      </h1>
      <p className="page-lead">
        Stacks are the assignments on the desk. Each one holds its essays, its rubric, and
        the marks that are ready to read.
      </p>
      {resumeCards.map((card) => (
        <p key={card.href} className="saved-note">
          {card.copy} <Link href={card.href}>Pick up where you left off</Link>
        </p>
      ))}
      <StackBoard />
      <p style={{ marginTop: "1.2rem" }}>
        <Link href="/rubrics">Rubric Shelf</Link>{" "}
        <span className="quiet">
          · {rubrics.length === 1 ? "1 rubric" : `${rubrics.length} rubrics`}
        </span>
      </p>
      {starter ? (
        <p>
          <Link href={`/rubrics/${starter.id}`}>{starter.name}</Link>{" "}
          <span className="quiet">
            is on the shelf · {sourceLabel(starter.source)} ·{" "}
            {formatPoints(totalPoints(starter.criteria))} points
          </span>
        </p>
      ) : null}
      {user.role === "developer" ? (
        <p className="quiet" style={{ marginTop: "1.2rem" }}>
          <Link href="/diagnostics">Diagnostics</Link> show how the desk is running.
        </p>
      ) : null}
    </>
  );
}
