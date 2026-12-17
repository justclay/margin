"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function FirstPassButton({
  stackId,
  remaining,
  hasKey,
}: {
  stackId: string;
  remaining: number;
  hasKey: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [left, setLeft] = useState(remaining);
  const [note, setNote] = useState("");

  async function run() {
    setPending(true);
    setNote("");
    let guard = 0;
    let outstanding = remaining;
    while (guard < 200 && outstanding > 0) {
      guard += 1;
      let body: { remaining?: number; graded?: number; failed?: number; error?: string } =
        {};
      let ok = false;
      try {
        const response = await fetch(`/api/stacks/${stackId}/first-pass`, {
          method: "POST",
        });
        body = (await response.json()) as typeof body;
        ok = response.ok && !body.error;
      } catch {
        setNote("First pass stopped before it could finish.");
        break;
      }
      if (!ok) {
        setNote(body.error || "First pass stopped before it could finish.");
        break;
      }
      outstanding = body.remaining ?? 0;
      setLeft(outstanding);
      router.refresh();
      if ((body.graded ?? 0) + (body.failed ?? 0) === 0) break;
    }
    setPending(false);
  }

  return (
    <div className="page-actions">
      <button
        className="btn"
        type="button"
        onClick={run}
        disabled={pending || !hasKey || remaining === 0}
      >
        {pending ? "First pass is running…" : "Run First pass"}
      </button>
      {pending ? (
        <p className="quiet" role="status">
          {left} still to read. Finished essays can be opened while the rest continue.
        </p>
      ) : null}
      {note ? (
        <p className="banner" role="alert">
          {note}
        </p>
      ) : null}
    </div>
  );
}
