"use client";

import { useState } from "react";
import { approveFairCopyAction, saveFairCopyAction } from "@/app/(app)/stacks/actions";
import { splitFlags } from "@/lib/review/highlight";

export function FairCopyEditor({
  stackId,
  essayId,
  initial,
}: {
  stackId: string;
  essayId: string;
  initial: string;
}) {
  const [text, setText] = useState(initial);
  const pieces = splitFlags(text);
  return (
    <div>
      <label className="field">
        <span>Fair copy</span>
        <textarea
          name="transcript"
          form="fair-copy-form"
          rows={16}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <span className="hint">
          Fix a word in place. Leave [illegible] where you still can’t read it, or
          [unclear: guess] where you are unsure.
        </span>
      </label>
      <div className="essay-sheet reading fair-preview" aria-label="Flagged words">
        {text.trim()
          ? pieces.map((piece, index) =>
              piece.flagged ? (
                <mark key={index} className="flagged">
                  {piece.text}
                </mark>
              ) : (
                <span key={index}>{piece.text}</span>
              ),
            )
          : "The transcription will show here, with uncertain words marked."}
      </div>
      <form id="fair-copy-form" className="page-actions" style={{ marginTop: "0.8rem" }}>
        <input type="hidden" name="stackId" value={stackId} />
        <input type="hidden" name="essayId" value={essayId} />
        <button className="btn btn-quiet" type="submit" formAction={saveFairCopyAction}>
          Save draft
        </button>
        <button className="btn" type="submit" formAction={approveFairCopyAction}>
          Approve fair copy
        </button>
      </form>
    </div>
  );
}
