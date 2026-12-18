import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth/current-user";
import { diagnosticsSnapshot } from "@/lib/diagnostics";
import { formatUsd, formatWhen, runKindLabel } from "@/lib/format";

export const metadata = { title: "Diagnostics" };

export default async function DiagnosticsPage() {
  const user = await requireUser();
  if (user.role !== "developer") notFound();
  const snap = await diagnosticsSnapshot();

  return (
    <>
      <PageHeader
        title="Diagnostics"
        lead="A quiet look at the desk for the person who keeps the server. Keys stay in the environment and are not shown here."
      />
      {snap.alertExceeded ? (
        <p className="note">
          Estimated model cost for the last 30 days is {formatUsd(snap.spent30Days)}, past
          the alert set at {formatUsd(snap.desk.spendingAlertUsd ?? 0)}. Grading stays
          open.
        </p>
      ) : null}
      <dl className="kv">
        <dt>Database</dt>
        <dd>Responding</dd>
        <dt>Node</dt>
        <dd>
          {snap.node} · {snap.environment}
        </dd>
        <dt>Session secret</dt>
        <dd>{snap.sessionSecret ? "Set" : "Missing"}</dd>
        <dt>File storage</dt>
        <dd>{snap.storage}</dd>
        <dt>Turnstile</dt>
        <dd>
          {snap.turnstile === "ready"
            ? "On"
            : snap.turnstile === "off"
              ? "Off"
              : "Half configured"}
        </dd>
        <dt>Reading model</dt>
        <dd>
          {snap.gemini ? "Key set" : "No key"} · {snap.desk.model}
        </dd>
        <dt>Fallback model</dt>
        <dd>{snap.fallbackModel ?? "Off"}</dd>
        <dt>Accounts</dt>
        <dd>
          {snap.teachers} teacher, {snap.developers} developer
        </dd>
        <dt>Last 30 days</dt>
        <dd>{formatUsd(snap.spent30Days)} estimated</dd>
        <dt>Failed sign-ins, 24h</dt>
        <dd>{snap.failedLoginsDay}</dd>
        <dt>Name veil</dt>
        <dd>{snap.desk.nameVeil ? "On" : "Off"}</dd>
        <dt>Canvas domain</dt>
        <dd>{snap.desk.canvasDomain}</dd>
      </dl>

      <h2 className="section-title">Recent model runs</h2>
      {snap.runs.length === 0 ? (
        <p className="quiet">No model runs yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Kind</th>
                <th>Model</th>
                <th>Tokens</th>
                <th>Cost</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {snap.runs.map((run) => (
                <tr key={run.id}>
                  <td>{formatWhen(run.createdAt)}</td>
                  <td>{runKindLabel(run.kind)}</td>
                  <td>{run.model}</td>
                  <td>
                    {run.tokensIn} in / {run.tokensOut} out
                  </td>
                  <td>{formatUsd(Number(run.cost))}</td>
                  <td>{run.error ?? (run.status === "error" ? "Error" : "Finished")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="section-title">Recent sign-in tries</h2>
      {snap.attempts.length === 0 ? (
        <p className="quiet">No sign-in tries yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Email</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {snap.attempts.map((attempt) => (
                <tr key={attempt.id}>
                  <td>{formatWhen(attempt.createdAt)}</td>
                  <td>{attempt.email}</td>
                  <td>{attempt.succeeded ? "Came in" : "Didn’t match"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
