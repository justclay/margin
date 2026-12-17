"use client";

import { useActionState, useState } from "react";
import {
  pasteEssayAction,
  splitPdfAction,
  uploadEssayAction,
  type FormState,
} from "@/app/(app)/stacks/actions";

const initial: FormState = { error: "", warning: "" };

export function HandInForm({ stackId }: { stackId: string }) {
  const [mode, setMode] = useState<"paste" | "file" | "split">("paste");
  return (
    <section className="panel">
      <p className="kicker">Hand-in</p>
      <h2>Add an essay</h2>
      <div className="segmented" role="group" aria-label="How the essay arrives">
        <button
          type="button"
          aria-pressed={mode === "paste"}
          onClick={() => setMode("paste")}
        >
          Paste
        </button>
        <button
          type="button"
          aria-pressed={mode === "file"}
          onClick={() => setMode("file")}
        >
          File
        </button>
        <button
          type="button"
          aria-pressed={mode === "split"}
          onClick={() => setMode("split")}
        >
          Split a PDF
        </button>
      </div>
      {mode === "paste" ? <PasteForm stackId={stackId} /> : null}
      {mode === "file" ? <FileForm stackId={stackId} /> : null}
      {mode === "split" ? <SplitForm stackId={stackId} /> : null}
    </section>
  );
}

function PasteForm({ stackId }: { stackId: string }) {
  const [state, action, pending] = useActionState(pasteEssayAction, initial);
  return (
    <form action={action} style={{ marginTop: "0.9rem" }}>
      <input type="hidden" name="stackId" value={stackId} />
      {state.error ? (
        <p className="banner" role="alert">
          {state.error}
        </p>
      ) : null}
      <label className="field">
        <span>Student name</span>
        <input name="studentName" required maxLength={200} />
      </label>
      <label className="field">
        <span>Essay</span>
        <textarea name="text" rows={10} placeholder="Paste the essay" />
      </label>
      <button className="btn" type="submit" disabled={pending}>
        {pending ? "Adding…" : "Add to the stack"}
      </button>
    </form>
  );
}

function FileForm({ stackId }: { stackId: string }) {
  const [state, action, pending] = useActionState(uploadEssayAction, initial);
  return (
    <form action={action} style={{ marginTop: "0.9rem" }}>
      <input type="hidden" name="stackId" value={stackId} />
      {state.error ? (
        <p className="banner" role="alert">
          {state.error}
        </p>
      ) : null}
      <label className="field">
        <span>Student name</span>
        <input name="studentName" required maxLength={200} />
      </label>
      <label className="field">
        <span>Essay file</span>
        <input
          name="file"
          type="file"
          required
          accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,text/plain,image/jpeg,image/png,image/webp,image/heic"
        />
        <span className="hint">
          PDF, Word (.docx), plain text, or a JPG, PNG, WebP, or HEIC photo. Up to 20 MB.
          A scanned page waits for a Fair copy.
        </span>
      </label>
      <button className="btn" type="submit" disabled={pending}>
        {pending ? "Reading the file…" : "Add to the stack"}
      </button>
    </form>
  );
}

function SplitForm({ stackId }: { stackId: string }) {
  const [state, action, pending] = useActionState(splitPdfAction, initial);
  return (
    <form action={action} style={{ marginTop: "0.9rem" }}>
      <input type="hidden" name="stackId" value={stackId} />
      {state.error ? (
        <p className="banner" role="alert">
          {state.error}
        </p>
      ) : null}
      <label className="field">
        <span>Combined PDF</span>
        <input name="file" type="file" required accept=".pdf,application/pdf" />
      </label>
      <label className="field">
        <span>Page ranges</span>
        <textarea
          name="plan"
          rows={6}
          required
          placeholder={"1-2: Maya Lin\n3-4: Devon Brooks"}
        />
        <span className="hint">
          One student per line. Pages left out of the list are not turned into essays.
        </span>
      </label>
      <button className="btn" type="submit" disabled={pending}>
        {pending ? "Splitting…" : "Split into hand-ins"}
      </button>
    </form>
  );
}
