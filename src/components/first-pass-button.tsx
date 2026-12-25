"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type ProgressEssay = {
  id: string;
  studentName: string;
  status: string;
  label: string;
  open: boolean;
};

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
  const [essays, setEssays] = useState<ProgressEssay[]>([]);

  async function refreshProgress() {
    const response = await fetch(`/api/stacks/${stackId}/first-pass`);
    if (!response.ok) return;
    const body = (await response.json()) as {
      remaining?: number;
      essays?: ProgressEssay[];
    };
    setLeft(body.remaining ?? 0);
    setEssays(body.essays ?? []);
    router.refresh();
  }

  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => {
      void refreshProgress();
    }, 900);
    return () => window.clearInterval(timer);
    // Poll while First pass is running so finished essays can be opened immediately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, stackId]);

  async function run() {
    setPending(true);
    setNote("");
    await refreshProgress();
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
      await refreshProgress();
      if ((body.graded ?? 0) + (body.failed ?? 0) === 0) break;
    }
    setPending(false);
    await refreshProgress();
  }

  return (
    <div>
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
      </div>
      {essays.length > 0 && (pending || essays.some((essay) => essay.open)) ? (
        <ul className="progress-list">
          {essays.map((essay) => (
            <li key={essay.id}>
              {essay.open ? (
                <Link href={`/stacks/${stackId}/essays/${essay.id}`}>
                  {essay.studentName}
                </Link>
              ) : (
                <span>{essay.studentName}</span>
              )}
              <span className="badge">{essay.label}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {note ? (
        <p className="banner" role="alert">
          {note}
        </p>
      ) : null}
    </div>
  );
}
