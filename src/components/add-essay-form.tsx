"use client";

import { useActionState } from "react";
import { addEssayAction } from "@/app/(app)/stack/actions";

export function AddEssayForm({ assignmentId }: { assignmentId: string }) {
  const [state, action, pending] = useActionState(addEssayAction, { error: "" });
  return (
    <form action={action} className="panel">
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <h2>Add an essay</h2>
      {state.error ? (
        <p className="banner" role="alert">
          {state.error}
        </p>
      ) : null}
      <label className="field">
        <span>Student name</span>
        <input name="studentName" required maxLength={120} />
      </label>
      <label className="field">
        <span>Paste the essay</span>
        <textarea
          name="essay"
          rows={8}
          placeholder="Or leave this blank and choose a file below."
        />
      </label>
      <label className="field">
        <span>Or a .txt, .docx, or PDF</span>
        <input
          name="file"
          type="file"
          accept=".txt,.docx,.pdf,text/plain,application/pdf"
        />
      </label>
      <button className="btn" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Put it on the stack"}
      </button>
    </form>
  );
}
