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
import { listRubrics } from "@/lib/rubric/store";
import { totalPoints } from "@/lib/rubric/schema";

export const metadata = { title: "Desk" };

export default async function DeskPage() {
  const user = await requireUser();
  const rubrics = (await listRubrics()).filter((rubric) => rubric.status === "ready");
  const starter = rubrics.find((rubric) => rubric.source === "starter");
  const hour = hourInTimeZone(new Date(), "America/Denver");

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
