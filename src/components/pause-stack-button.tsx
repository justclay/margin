"use client";

import { useState } from "react";

export function PauseStackButton({
  stackId,
  essayId,
}: {
  stackId: string;
  essayId: string;
}) {
  const [note, setNote] = useState("");
  return (
    <div>
      <button
        className="btn btn-quiet"
        type="button"
        onClick={() => {
          void fetch(`/api/stacks/${stackId}/pause`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ essayId }),
          })
            .then((response) => response.json())
            .then((body: { message?: string; error?: string }) => {
              setNote(body.message || body.error || "Saved your spot.");
            });
        }}
      >
        Pause for tonight
      </button>
      {note ? <p className="saved-note">{note}</p> : null}
    </div>
  );
}
