"use client";

import { useActionState } from "react";
import { createPairingCodeAction } from "@/app/(app)/settings/actions";
import { CopyButton } from "@/components/copy-button";
import { formatWhen } from "@/lib/format";

type PairingState = {
  error: string;
  code: string;
  expiresAt: string;
};

const initial: PairingState = { error: "", code: "", expiresAt: "" };

export function PairingCodeForm() {
  const [state, action, pending] = useActionState(createPairingCodeAction, initial);
  return (
    <div>
      <form action={action} className="button-row">
        <label className="field" style={{ margin: 0, minWidth: "14rem" }}>
          <span>Device name</span>
          <input name="label" defaultValue="Chrome" maxLength={200} />
        </label>
        <button className="btn" type="submit" disabled={pending}>
          {pending ? "Making a code…" : "Make a pairing code"}
        </button>
      </form>
      {state.error ? (
        <p className="banner" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.code ? (
        <div className="panel" style={{ marginTop: "0.9rem" }}>
          <p className="kicker">Pairing code</p>
          <p className="reading" style={{ letterSpacing: "0.12em", margin: "0.35rem 0" }}>
            {state.code}
          </p>
          <p className="quiet">
            Shown once. It expires {formatWhen(new Date(state.expiresAt))}. Enter it in
            the Margin extension.
          </p>
          <div className="button-row" style={{ marginTop: "0.7rem" }}>
            <CopyButton value={state.code} label="Copy code" />
          </div>
        </div>
      ) : null}
    </div>
  );
}
