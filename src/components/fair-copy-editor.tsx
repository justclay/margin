"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { approveFairCopyAction, saveFairCopyAction } from "@/app/(app)/stacks/actions";
import { splitFlags } from "@/lib/review/highlight";

export function FairCopyEditor({
  stackId,
  essayId,
  initial,
  studentName,
  kind,
}: {
  stackId: string;
  essayId: string;
  initial: string;
  studentName: string;
  kind: "image" | "pdf" | "file" | "none";
}) {
  const [text, setText] = useState(initial);
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(kind === "none" ? 0 : 1);
  const [flagIndex, setFlagIndex] = useState(0);
  const transcriptRef = useRef<HTMLTextAreaElement | null>(null);
  const pieces = splitFlags(text);
  const flags = useMemo(
    () =>
      pieces.flatMap((piece, index) =>
        piece.flagged ? [{ index, text: piece.text }] : [],
      ),
    [pieces],
  );

  useEffect(() => {
    if (kind !== "pdf" && kind !== "image") return;
    void fetch(`/api/submissions/${essayId}/scan?meta=1`)
      .then((response) => response.json())
      .then((body: { pages?: number }) => {
        if (body.pages && body.pages > 0) setPages(body.pages);
      })
      .catch(() => undefined);
  }, [essayId, kind]);

  function jump(delta: number) {
    if (flags.length === 0) return;
    const next = (flagIndex + delta + flags.length) % flags.length;
    setFlagIndex(next);
    const token = flags[next]?.text;
    const area = transcriptRef.current;
    if (token && area) {
      let from = 0;
      for (let i = 0; i <= next; i += 1) {
        const piece = flags[i]?.text ?? "";
        from = text.indexOf(piece, from);
        if (i === next && from >= 0) {
          area.focus();
          area.setSelectionRange(from, from + piece.length);
        }
        from += piece.length;
      }
    }
  }

  const scanSrc =
    kind === "image" || kind === "pdf"
      ? `/api/submissions/${essayId}/scan?page=${page}`
      : null;

  return (
    <div className="fair-split">
      <section className="scan-pane">
        <div className="scan-toolbar">
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() => setZoom((value) => Math.max(0.6, value - 0.2))}
          >
            Zoom out
          </button>
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() => setZoom((value) => Math.min(2.4, value + 0.2))}
          >
            Zoom in
          </button>
          {pages > 1 ? (
            <>
              <button
                className="btn btn-quiet"
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                Previous page
              </button>
              <span className="quiet">
                Page {page} of {pages}
              </span>
              <button
                className="btn btn-quiet"
                type="button"
                disabled={page >= pages}
                onClick={() => setPage((value) => Math.min(pages, value + 1))}
              >
                Next page
              </button>
            </>
          ) : null}
        </div>
        <div className="scan-frame">
          {scanSrc ? (
            // Private scan, shown only to a signed-in session.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={scanSrc}
              alt={`Scan for ${studentName}`}
              style={{ width: `${zoom * 100}%` }}
            />
          ) : (
            <p className="quiet">No scan is stored for this hand-in.</p>
          )}
        </div>
      </section>
      <section className="fair-pane">
        <div className="page-actions">
          <button className="btn btn-quiet" type="button" onClick={() => jump(-1)}>
            Previous flagged word
          </button>
          <button className="btn btn-quiet" type="button" onClick={() => jump(1)}>
            Next flagged word
          </button>
          <span className="quiet">
            {flags.length === 0
              ? "No flagged words"
              : `${flagIndex + 1} of ${flags.length} flagged`}
          </span>
        </div>
        <label className="field">
          <span>Fair copy</span>
          <textarea
            ref={transcriptRef}
            name="transcript"
            form="fair-copy-form"
            rows={10}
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
                  <mark
                    key={index}
                    className={
                      flags[flagIndex]?.index === index
                        ? "flagged flag-active"
                        : "flagged"
                    }
                  >
                    {piece.text}
                  </mark>
                ) : (
                  <span key={index}>{piece.text}</span>
                ),
              )
            : "The transcription will show here, with uncertain words marked."}
        </div>
        <form
          id="fair-copy-form"
          className="page-actions"
          style={{ marginTop: "0.8rem" }}
        >
          <input type="hidden" name="stackId" value={stackId} />
          <input type="hidden" name="essayId" value={essayId} />
          <button className="btn btn-quiet" type="submit" formAction={saveFairCopyAction}>
            Save draft
          </button>
          <button className="btn" type="submit" formAction={approveFairCopyAction}>
            Confirm Fair copy & grade
          </button>
        </form>
      </section>
    </div>
  );
}
