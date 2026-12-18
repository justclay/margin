import { PageHeader } from "@/components/page-header";
import { saveSettingsAction } from "@/app/(app)/settings/actions";
import { geminiFallbackModel } from "@/lib/env";
import { ensureSettings } from "@/lib/settings";

export const metadata = { title: "Settings" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const settings = await ensureSettings();
  const fallback = geminiFallbackModel(settings.model);
  const params = await searchParams;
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
            The Canvas site for the school. The connection itself comes later.
          </span>
        </label>
        <button className="btn" type="submit">
          Save settings
        </button>
      </form>
    </>
  );
}
