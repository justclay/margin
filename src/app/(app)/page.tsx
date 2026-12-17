import Link from "next/link";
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
        The desk is quiet. Rubrics live on the shelf. Essays will gather in the stack once
        a class is connected.
      </p>
      <div className="cards">
        <Link className="card" href="/rubrics">
          <p className="kicker">Rubric Shelf</p>
          <h2>{rubrics.length === 1 ? "1 rubric" : `${rubrics.length} rubrics`}</h2>
          <p>Open the shelf to read, duplicate, or write one.</p>
        </Link>
        <Link className="card" href="/stack">
          <p className="kicker">Stack</p>
          <h2>Nothing waiting</h2>
          <p>Essays for an assignment will pile up here later.</p>
        </Link>
      </div>
      {starter ? (
        <p>
          <Link href={`/rubrics/${starter.id}`}>{starter.name}</Link>{" "}
          <span className="quiet">
            is on the shelf · {sourceLabel(starter.source)} ·{" "}
            {formatPoints(totalPoints(starter.criteria))} points
          </span>
        </p>
      ) : null}
      <div className="margin-note">
        <p className="reading">
          A margin note will sit on a soft highlight, like this:{" "}
          <mark>the claim needs a clearer because</mark>.
        </p>
      </div>
      {user.role === "developer" ? (
        <p className="quiet" style={{ marginTop: "1.2rem" }}>
          <Link href="/diagnostics">Diagnostics</Link> show how the desk is running.
        </p>
      ) : null}
    </>
  );
}
