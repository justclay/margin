import Link from "next/link";
import { loadSampleAction } from "@/app/(app)/stacks/actions";
import { formatCost } from "@/lib/format";
import { ensureSettings } from "@/lib/settings";
import { SAMPLE_STACK_TITLE } from "@/lib/stack/sample";
import { listStacks, spentLast30Days } from "@/lib/stack/store";
import { stackStatusLabel } from "@/lib/stack/status";

export async function StackBoard() {
  const [stacks, settings] = await Promise.all([listStacks(), ensureSettings()]);
  const spent = await spentLast30Days();
  const alert = settings.spendingAlertUsd;
  const sample = stacks.some((stack) => stack.title === SAMPLE_STACK_TITLE);

  return (
    <section>
      <div className="page-actions" style={{ margin: "0.4rem 0 0.9rem" }}>
        <Link className="btn" href="/stacks/new">
          New Stack
        </Link>
        <form action={loadSampleAction}>
          <button className="btn btn-quiet" type="submit">
            {sample ? "Open sample Stack" : "Load sample Stack"}
          </button>
        </form>
      </div>
      <p className="quiet">Last 30 days · {formatCost(spent)} estimated</p>
      {alert != null && spent >= alert ? (
        <p className="note">
          Estimated model cost for the last 30 days is {formatCost(spent)}, past the alert
          at {formatCost(alert)}. Grading stays open.
        </p>
      ) : null}
      {stacks.length === 0 ? (
        <section className="panel" style={{ marginTop: "1rem" }}>
          <h2>No stacks yet</h2>
          <p className="quiet">
            A stack is one assignment and the essays that belong to it. Start one when you
            have a prompt and a rubric.
          </p>
        </section>
      ) : (
        <div className="table-wrap" style={{ marginTop: "1rem" }}>
          <table>
            <thead>
              <tr>
                <th>Stack</th>
                <th>Rubric</th>
                <th>Essays</th>
                <th>Signed off</th>
                <th>Status</th>
                <th>Cost</th>
              </tr>
            </thead>
            <tbody>
              {stacks.map((stack) => (
                <tr key={stack.id}>
                  <td>
                    <Link href={`/stacks/${stack.id}`}>{stack.title}</Link>
                    {stack.canvasDomain ? (
                      <div className="quiet">From Canvas · {stack.canvasDomain}</div>
                    ) : null}
                    {stack.flaggedCount > 0 ? (
                      <div className="quiet">
                        {stack.flaggedCount === 1
                          ? "1 essay needs a look"
                          : `${stack.flaggedCount} essays need a look`}
                      </div>
                    ) : null}
                  </td>
                  <td>{stack.rubricName ?? "No rubric yet"}</td>
                  <td>{stack.essayCount}</td>
                  <td>
                    {stack.signedOffCount} of {stack.essayCount}
                  </td>
                  <td>
                    <span className="badge">{stackStatusLabel(stack.status)}</span>
                  </td>
                  <td>{formatCost(stack.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
