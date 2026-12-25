import { PageHeader } from "@/components/page-header";
import { PairingCodeForm } from "@/components/pairing-code";
import { saveSettingsAction, revokeDeviceAction } from "@/app/(app)/settings/actions";
import { requireUser } from "@/lib/auth/current-user";
import { geminiFallbackModel } from "@/lib/env";
import { listPairedDevices } from "@/lib/extension/pairing";
import { formatWhen } from "@/lib/format";
import { ensureSettings } from "@/lib/settings";

export const metadata = { title: "Settings" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const user = await requireUser();
  const settings = await ensureSettings();
  const devices = await listPairedDevices(user.id);
  const fallback = geminiFallbackModel(settings.model);
  const params = await searchParams;
  const extraDomains = Array.isArray(settings.canvasExtraDomains)
    ? settings.canvasExtraDomains.join("\n")
    : "";
  return (
    <>
      <PageHeader
        title="Settings"
        lead="A few choices for how Margin reads and, later, how it writes in the margin. Nothing here is sent anywhere until you use it."
      />
      {params.saved ? <p className="saved-note">Saved.</p> : null}
      <form action={saveSettingsAction} className="narrow">
        <label className="field">
          <span>Provider</span>
          <input defaultValue="Gemini" readOnly />
          <span className="hint">
            Rubric reading uses Gemini. The key stays in the server environment.
          </span>
        </label>
        <label className="field">
          <span>Model</span>
          <input name="model" defaultValue={settings.model} required />
          <span className="hint">
            {fallback
              ? `If this model is busy, Margin tries ${fallback} and records the model that answered.`
              : "Fallback is off. A busy model stops this reading until you try again."}
          </span>
        </label>
        <label className="field">
          <span>Voice</span>
          <textarea name="voice" defaultValue={settings.voice} rows={4} required />
          <span className="hint">
            A standing note included with every stack. Each stack also chooses a tone and
            a length.
          </span>
        </label>
        <label className="field">
          <span>Spending alert (USD)</span>
          <input
            name="spendingAlert"
            type="number"
            min="0"
            step="1"
            defaultValue={settings.spendingAlertUsd ?? ""}
          />
          <span className="hint">
            A quiet note appears on the Desk when the estimated cost of the last 30 days
            passes this amount. Grading is never stopped. Leave blank to skip the alert.
          </span>
        </label>
        <label className="field">
          <span>Reading size</span>
          <select name="readingSize" defaultValue={settings.readingSize}>
            <option value="small">Small</option>
            <option value="standard">Standard</option>
            <option value="large">Large</option>
          </select>
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            name="readingClear"
            defaultChecked={settings.readingFont === "clear"}
          />
          <span>Use a clearer reading font on the Review desk.</span>
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            name="breakNudges"
            defaultChecked={settings.breakNudges}
          />
          <span>
            Offer a gentle stretch reminder after 25 minutes of reviewing. Off unless you
            turn it on.
          </span>
        </label>
        <label className="check-row">
          <input type="checkbox" name="nameVeil" defaultChecked={settings.nameVeil} />
          <span>
            Keep student names off the page that goes to the model.
            <span className="hint" style={{ display: "block" }}>
              This takes effect when essays are read. It does not change the shelf.
            </span>
          </span>
        </label>
        <label className="field">
          <span>Canvas domain</span>
          <input name="canvasDomain" defaultValue={settings.canvasDomain} required />
          <span className="hint">
            The school Canvas site. The extension may pull from this host.
          </span>
        </label>
        <label className="field">
          <span>Sandbox Canvas domains</span>
          <textarea
            name="canvasExtraDomains"
            defaultValue={extraDomains}
            rows={3}
            placeholder={"canvas.docker\nlocalhost:3000"}
          />
          <span className="hint">
            Optional extra hosts for a local Canvas, one per line. Use these when you are
            testing away from the school site.
          </span>
        </label>
        <button className="btn" type="submit">
          Save settings
        </button>
      </form>

      <section className="narrow" style={{ marginTop: "2rem" }}>
        <p className="kicker">Extension</p>
        <h2 className="section-title">Pair a browser</h2>
        <p className="quiet">
          Make a short-lived code, then enter it in the Margin extension. The code is
          shown once. A paired browser can pull essays; it never receives your password.
        </p>
        <div style={{ marginTop: "0.9rem" }}>
          <PairingCodeForm />
        </div>
        <h3 className="section-title">Paired devices</h3>
        {devices.length === 0 ? (
          <p className="quiet">No browser is paired yet.</p>
        ) : (
          <div className="shelf">
            {devices.map((device) => (
              <article key={device.id} className="panel rubric-row">
                <div>
                  <h2>{device.label}</h2>
                  <p className="rubric-meta">
                    <span>Paired {formatWhen(device.createdAt)}</span>
                    <span>
                      Last used{" "}
                      {device.lastUsedAt ? formatWhen(device.lastUsedAt) : "not yet"}
                    </span>
                  </p>
                </div>
                <form action={revokeDeviceAction}>
                  <input type="hidden" name="id" value={device.id} />
                  <button className="btn btn-quiet" type="submit">
                    Revoke
                  </button>
                </form>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
