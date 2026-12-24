"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ThemeSwitch } from "@/components/theme-switch";
import type { ThemeName } from "@/lib/auth/constants";
import { formatPoints } from "@/lib/format";
import { highlightAnchors } from "@/lib/review/highlight";
import { clampMark, reviewShortcut, type ReviewShortcut } from "@/lib/review/keyboard";
import {
  parseReadingFont,
  parseReadingSize,
  readingSizeLabel,
  type ComfortPrefs,
  type ReadingSize,
} from "@/lib/review/comfort";
import { BREAK_NUDGE_COPY, shouldShowBreakNudge } from "@/lib/review/nudge";
import {
  essayNumber,
  filterRail,
  neighborEssay,
  reviewRailPill,
  signedOffCount,
  unsignedCount,
  type RailEssay,
  type RailFilter,
} from "@/lib/review/rail";
import { secondsPerEssay, timeLeftCue } from "@/lib/review/time-left";
import { roundPoints } from "@/lib/marks/sum";

type Criterion = {
  id: string;
  name: string;
  min: number;
  max: number;
  aiMark: number | null;
  finalMark: number | null;
  confidence: number | null;
  evidenceQuotes: string[];
};

type Note = {
  id: string;
  text: string;
  anchoredPassage: string | null;
  author: string;
  criterionId: string | null;
};

export function ReviewDesk({
  stackId,
  stackTitle,
  essayId,
  studentName,
  status,
  secondLook,
  secondLookReason,
  text,
  notes: initialNotes,
  criteria,
  overallNote,
  essays,
  comfort: initialComfort,
  canvasLinked,
  nameVeil,
  costLabel,
  needsCopy,
  canGrade,
  pullFlagDetail,
  gradingError,
  theme,
}: {
  stackId: string;
  stackTitle: string;
  essayId: string;
  studentName: string;
  status: string;
  secondLook: boolean;
  secondLookReason: string | null;
  text: string;
  notes: Note[];
  criteria: Criterion[];
  overallNote: string;
  essays: RailEssay[];
  comfort: ComfortPrefs;
  canvasLinked: boolean;
  nameVeil: boolean;
  costLabel: string;
  needsCopy: boolean;
  canGrade: boolean;
  pullFlagDetail: string | null;
  gradingError: string | null;
  theme: ThemeName;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<RailFilter>("all");
  const [comfort, setComfort] = useState(initialComfort);
  const [marks, setMarks] = useState<Record<string, string>>(
    Object.fromEntries(
      criteria.map((line) => [
        line.id,
        line.finalMark == null ? "" : formatPoints(line.finalMark),
      ]),
    ),
  );
  const [overall, setOverall] = useState(overallNote);
  const [notes, setNotes] = useState(initialNotes);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);
  const [comfortOpen, setComfortOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [focusedCriterion, setFocusedCriterion] = useState(0);
  const [pauseNote, setPauseNote] = useState("");
  const [nudge, setNudge] = useState(false);
  const [adding, setAdding] = useState(false);
  const [draftNote, setDraftNote] = useState("");
  const [draftPassage, setDraftPassage] = useState("");
  const [sessionStart] = useState(() => Date.now());
  const [signedThisSession, setSignedThisSession] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const saveTimer = useRef<number | null>(null);
  const noteRefs = useRef<Record<string, HTMLElement | null>>({});

  const visible = filterRail(essays, filter);
  const remaining = unsignedCount(essays);
  const done = signedOffCount(essays);
  const pace = secondsPerEssay({
    remaining,
    signedOffThisSession: signedThisSession,
    elapsedMs: now - sessionStart,
  });
  const prev = neighborEssay(essays, essayId, -1);
  const next = neighborEssay(essays, essayId, 1);
  const anchors = useMemo(() => {
    const fromNotes = notes.flatMap((note) =>
      note.anchoredPassage ? [{ id: note.id, quote: note.anchoredPassage }] : [],
    );
    const fromMarks = criteria.flatMap((line) =>
      line.evidenceQuotes.map((quote, index) => ({
        id: `mark-${line.id}-${index}`,
        quote,
      })),
    );
    return [...fromNotes, ...fromMarks];
  }, [notes, criteria]);
  const pieces = useMemo(() => highlightAnchors(text, anchors), [text, anchors]);
  const total = criteria.reduce((sum, line) => {
    const amount = Number(marks[line.id]);
    return Number.isFinite(amount) && marks[line.id]?.trim() ? sum + amount : sum;
  }, 0);
  const possible = roundPoints(criteria.reduce((sum, line) => sum + line.max, 0));
  const lowConfidence =
    secondLook ||
    criteria.some((line) => line.confidence != null && line.confidence < 0.55);

  const persistComfort = useCallback(async (next: ComfortPrefs) => {
    setComfort(next);
    await fetch("/api/settings/comfort", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
  }, []);

  const markSaved = useCallback(() => {
    setSaved("Saved a moment ago");
  }, []);

  const post = useCallback(
    async (payload: Record<string, unknown>) => {
      const response = await fetch(`/api/review/${essayId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as {
        error?: string;
        finished?: boolean;
        nextEssayId?: string | null;
      };
      if (!response.ok) {
        setError(body.error || "Margin could not save that change.");
        return null;
      }
      setError("");
      markSaved();
      return body;
    },
    [essayId, markSaved],
  );

  const queueMarks = useCallback(
    (nextMarks: Record<string, string>) => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        const payload = criteria.flatMap((line) => {
          const raw = nextMarks[line.id]?.trim() ?? "";
          if (!raw) return [];
          const finalMark = Number(raw);
          return Number.isFinite(finalMark) ? [{ criterionId: line.id, finalMark }] : [];
        });
        void post({ action: "marks", marks: payload });
      }, 450);
    },
    [criteria, post],
  );

  const go = useCallback(
    (id: string | null | undefined) => {
      if (!id) return;
      router.push(`/stacks/${stackId}/essays/${id}`);
    },
    [router, stackId],
  );

  const signOff = useCallback(async () => {
    const body = await post({ action: "sign_off" });
    if (!body) return;
    setSignedThisSession((count) => count + 1);
    if (body.finished) {
      router.push(`/stacks/${stackId}/finished`);
      return;
    }
    if (body.nextEssayId) go(body.nextEssayId);
    else router.refresh();
  }, [go, post, router, stackId]);

  const pauseTonight = useCallback(async () => {
    const response = await fetch(`/api/stacks/${stackId}/pause`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ essayId }),
    });
    const body = (await response.json()) as { message?: string; error?: string };
    setPauseNote(body.message || body.error || "Saved your spot.");
  }, [essayId, stackId]);

  useEffect(() => {
    const started = Number(sessionStorage.getItem("margin-review-started") || "0");
    if (!started) sessionStorage.setItem("margin-review-started", String(Date.now()));
    const tick = window.setInterval(() => {
      const stamp = Date.now();
      setNow(stamp);
      const start = Number(
        sessionStorage.getItem("margin-review-started") || String(stamp),
      );
      setNudge(
        shouldShowBreakNudge({
          enabled: comfort.breakNudges,
          startedAt: start,
          now: stamp,
          dismissed: sessionStorage.getItem("margin-break-dismissed") === "1",
        }),
      );
    }, 15_000);
    return () => window.clearInterval(tick);
  }, [comfort.breakNudges]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const shortcut = reviewShortcut({
        key: event.key,
        target: event.target as HTMLElement,
        metaKey: event.metaKey,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
      });
      if (!shortcut) return;
      if (shortcut.type === "criterion_next" && event.key === "Tab") {
        event.preventDefault();
      } else if (shortcut.type !== "help") {
        event.preventDefault();
      }
      handleShortcut(shortcut);
    }
    function handleShortcut(shortcut: ReviewShortcut) {
      if (shortcut.type === "prev") go(prev?.id);
      if (shortcut.type === "next") go(next?.id);
      if (shortcut.type === "sign_off") void signOff();
      if (shortcut.type === "help") setHelpOpen((open) => !open);
      if (shortcut.type === "dismiss") {
        setHelpOpen(false);
        setComfortOpen(false);
      }
      if (shortcut.type === "criterion_next") {
        setFocusedCriterion((index) => Math.min(criteria.length - 1, index + 1));
      }
      if (shortcut.type === "criterion_prev") {
        setFocusedCriterion((index) => Math.max(0, index - 1));
      }
      if (shortcut.type === "set_mark") {
        const line = criteria[focusedCriterion];
        if (!line) return;
        const value = clampMark(shortcut.value, line.min, line.max);
        setMarks((current) => {
          const nextMarks = { ...current, [line.id]: formatPoints(value) };
          queueMarks(nextMarks);
          return nextMarks;
        });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [criteria, focusedCriterion, go, next?.id, prev?.id, queueMarks, signOff]);

  useEffect(() => {
    if (!activeId) return;
    const mark = document.querySelector(`[data-anchor~="${CSS.escape(activeId)}"]`);
    mark?.scrollIntoView({ block: "center", behavior: "smooth", inline: "nearest" });
    noteRefs.current[activeId]?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }, [activeId]);

  return (
    <div
      className={`review-desk reading-${comfort.readingSize} font-${comfort.readingFont}`}
    >
      <header className="review-top">
        <div>
          <p className="kicker">
            <Link href="/">Desk</Link>
            {" · "}
            <Link href={`/stacks/${stackId}`}>{stackTitle}</Link>
          </p>
          <h1 className="page-title">{studentName}</h1>
          <p className="quiet">
            Essay {essayNumber(essays, essayId)} of {essays.length}
            {nameVeil ? " · Name veil is on" : ""}
            {` · ${costLabel} on this essay`}
          </p>
        </div>
        <div className="page-actions">
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() => go(prev?.id)}
            disabled={!prev}
          >
            Previous
          </button>
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() => go(next?.id)}
            disabled={!next}
          >
            Next
          </button>
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() => void pauseTonight()}
          >
            Pause for tonight
          </button>
          <button
            className="btn btn-quiet"
            type="button"
            aria-expanded={comfortOpen}
            onClick={() => setComfortOpen((open) => !open)}
          >
            Reading comfort
          </button>
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() => setHelpOpen(true)}
          >
            Shortcuts
          </button>
          <ThemeSwitch current={theme} persist />
        </div>
      </header>

      {pauseNote ? <p className="saved-note">{pauseNote}</p> : null}
      {error ? (
        <p className="banner" role="alert">
          {error}
        </p>
      ) : null}
      {nudge ? (
        <p className="note break-nudge">
          {BREAK_NUDGE_COPY}{" "}
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() => {
              sessionStorage.setItem("margin-break-dismissed", "1");
              setNudge(false);
            }}
          >
            Dismiss
          </button>
        </p>
      ) : null}
      {pullFlagDetail ? <p className="banner">{pullFlagDetail}</p> : null}
      {secondLook && status !== "signed_off" ? (
        <p className="note">
          Second look{secondLookReason ? ` · ${secondLookReason}` : ""}
        </p>
      ) : null}
      {gradingError && status !== "graded" && status !== "signed_off" ? (
        <p className="banner">{gradingError}</p>
      ) : null}

      {comfortOpen ? (
        <div className="comfort-menu panel">
          <p className="kicker">Reading comfort</p>
          <div className="segmented" role="group" aria-label="Text size">
            {(["small", "standard", "large"] as ReadingSize[]).map((size) => (
              <button
                key={size}
                type="button"
                aria-pressed={comfort.readingSize === size}
                onClick={() =>
                  void persistComfort({ ...comfort, readingSize: parseReadingSize(size) })
                }
              >
                {readingSizeLabel(size)}
              </button>
            ))}
          </div>
          <label className="check-row">
            <input
              type="checkbox"
              checked={comfort.readingFont === "clear"}
              onChange={(event) =>
                void persistComfort({
                  ...comfort,
                  readingFont: parseReadingFont(event.target.checked ? "clear" : "serif"),
                })
              }
            />
            <span>Use a clearer reading font</span>
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={comfort.breakNudges}
              onChange={(event) =>
                void persistComfort({ ...comfort, breakNudges: event.target.checked })
              }
            />
            <span>Gentle break nudge after 25 minutes</span>
          </label>
        </div>
      ) : null}

      <div className="review-panes">
        <aside className="stack-rail panel">
          <p className="kicker">This Stack</p>
          <div className="segmented rail-filter" role="group" aria-label="Essay filter">
            {(
              [
                ["all", "All"],
                ["needs_review", "Needs review"],
                ["second_look", "Second look"],
              ] as [RailFilter, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="progress-track" aria-hidden="true">
            <span
              className="progress-fill"
              style={{ width: `${essays.length ? (done / essays.length) * 100 : 0}%` }}
            />
          </div>
          <p className="quiet time-left">
            {timeLeftCue({
              remaining,
              signedOffThisSession: signedThisSession,
              elapsedMs: now - sessionStart,
              defaultSecondsPerEssay: pace,
            })}
          </p>
          <ol className="rail-list">
            {visible.map((essay) => (
              <li key={essay.id}>
                <Link
                  href={`/stacks/${stackId}/essays/${essay.id}`}
                  className={essay.id === essayId ? "rail-item current" : "rail-item"}
                  aria-current={essay.id === essayId ? "page" : undefined}
                >
                  <span>{essay.studentName}</span>
                  <span
                    className={`pill pill-${reviewRailPill(essay, essayId).replace(" ", "-").toLowerCase()}`}
                  >
                    {reviewRailPill(essay, essayId)}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </aside>

        <section className="reading-pane">
          {text ? (
            <div className="essay-with-margin">
              <article className="essay-sheet reading">
                {pieces.map((piece, index) =>
                  piece.marked ? (
                    <mark
                      key={index}
                      data-anchor={piece.ids.join(" ")}
                      className={
                        piece.ids.includes(activeId ?? "") ? "mark-active" : undefined
                      }
                      onMouseEnter={() => setActiveId(piece.ids[0] ?? null)}
                      onClick={() => setActiveId(piece.ids[0] ?? null)}
                    >
                      {piece.text}
                    </mark>
                  ) : (
                    <span key={index}>{piece.text}</span>
                  ),
                )}
              </article>
              <div className="margin-rule" aria-hidden="true" />
              <div className="pinned-notes">
                {notes.length === 0 ? (
                  <p className="quiet">No Margin notes beside this essay yet.</p>
                ) : (
                  notes.map((note) => (
                    <article
                      key={note.id}
                      ref={(node) => {
                        noteRefs.current[note.id] = node;
                      }}
                      className={
                        activeId === note.id ? "pinned-note active" : "pinned-note"
                      }
                      onMouseEnter={() => setActiveId(note.id)}
                      onClick={() => setActiveId(note.id)}
                    >
                      {note.anchoredPassage ? (
                        <p className="note-passage">{note.anchoredPassage}</p>
                      ) : null}
                      <textarea
                        rows={3}
                        defaultValue={note.text}
                        aria-label="Margin note"
                        onBlur={(event) => {
                          if (event.target.value.trim() !== note.text) {
                            void post({
                              action: "update_note",
                              noteId: note.id,
                              text: event.target.value,
                            }).then(() =>
                              setNotes((current) =>
                                current.map((item) =>
                                  item.id === note.id
                                    ? { ...item, text: event.target.value.trim() }
                                    : item,
                                ),
                              ),
                            );
                          }
                        }}
                      />
                      <div className="page-actions">
                        <span className="hint">
                          {note.author === "teacher" ? "You" : "Margin"}
                        </span>
                        <button
                          className="btn btn-quiet"
                          type="button"
                          onClick={() =>
                            void post({ action: "remove_note", noteId: note.id }).then(
                              () =>
                                setNotes((current) =>
                                  current.filter((item) => item.id !== note.id),
                                ),
                            )
                          }
                        >
                          Delete
                        </button>
                      </div>
                    </article>
                  ))
                )}
                {adding ? (
                  <form
                    className="pinned-note"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void post({
                        action: "add_note",
                        text: draftNote,
                        passage: draftPassage,
                      }).then((body) => {
                        if (!body) return;
                        setAdding(false);
                        setDraftNote("");
                        setDraftPassage("");
                        router.refresh();
                      });
                    }}
                  >
                    <label className="field">
                      <span>Passage</span>
                      <textarea
                        rows={2}
                        value={draftPassage}
                        onChange={(event) => setDraftPassage(event.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span>Note</span>
                      <textarea
                        rows={3}
                        value={draftNote}
                        onChange={(event) => setDraftNote(event.target.value)}
                      />
                    </label>
                    <button className="btn" type="submit">
                      Add Margin note
                    </button>
                  </form>
                ) : (
                  <button
                    className="btn btn-quiet"
                    type="button"
                    onClick={() => setAdding(true)}
                  >
                    Add a Margin note
                  </button>
                )}
              </div>
            </div>
          ) : (
            <section className="panel">
              <h2>No essay text yet</h2>
              <p className="quiet">
                Margin did not invent text for this file. Open the Fair copy check to
                transcribe it.
              </p>
              {needsCopy ? (
                <p>
                  <Link href={`/stacks/${stackId}/essays/${essayId}/fair-copy`}>
                    Fair copy check
                  </Link>
                </p>
              ) : null}
            </section>
          )}
        </section>

        <aside className="marks-rail panel">
          <div className="marks-scroll">
            <p className="kicker">Marks</p>
            {lowConfidence && status !== "signed_off" ? (
              <p className="second-look-flag">
                Second look · a score here needs your eye
              </p>
            ) : null}
            {criteria.length === 0 ? (
              <p className="quiet">This stack needs a rubric before it has marks.</p>
            ) : (
              <ul className="mark-list">
                {criteria.map((line, index) => (
                  <li
                    key={line.id}
                    className={
                      index === focusedCriterion ? "mark-row focused" : "mark-row"
                    }
                  >
                    <button
                      type="button"
                      className="mark-focus"
                      onClick={() => setFocusedCriterion(index)}
                    >
                      <span>{line.name}</span>
                      <span className="hint">
                        {formatPoints(line.min)}–{formatPoints(line.max)}
                        {line.aiMark != null
                          ? ` · First pass ${formatPoints(line.aiMark)}`
                          : ""}
                      </span>
                    </button>
                    <input
                      className="points-input"
                      inputMode="decimal"
                      aria-label={`${line.name} mark`}
                      value={marks[line.id] ?? ""}
                      onFocus={() => setFocusedCriterion(index)}
                      onChange={(event) => {
                        const nextMarks = { ...marks, [line.id]: event.target.value };
                        setMarks(nextMarks);
                        queueMarks(nextMarks);
                      }}
                    />
                    {line.evidenceQuotes[0] ? (
                      <button
                        type="button"
                        className="quote-jump"
                        onClick={() => setActiveId(`mark-${line.id}-0`)}
                      >
                        “{line.evidenceQuotes[0].slice(0, 72)}
                        {line.evidenceQuotes[0].length > 72 ? "…" : ""}”
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            <p className="total-line">
              {formatPoints(total)} of {formatPoints(possible)}
            </p>
            <label className="field">
              <span>Overall note</span>
              <textarea
                rows={4}
                value={overall}
                onChange={(event) => setOverall(event.target.value)}
                onBlur={() => void post({ action: "overall", text: overall })}
              />
            </label>
            {canGrade ? (
              <p className="hint">
                First pass can be run again from the stack if you want a fresh reading.
              </p>
            ) : null}
            {canvasLinked ? (
              <p className="hint">
                After the stack is signed off, Return to Canvas is on the finish screen.
              </p>
            ) : null}
          </div>
          <div className="sign-off-dock">
            <p className="saved-quiet" aria-live="polite">
              {saved}
            </p>
            {status === "signed_off" ? (
              <p className="quiet">This essay is signed off.</p>
            ) : (
              <button
                className="btn sign-off"
                type="button"
                onClick={() => void signOff()}
              >
                Sign off
              </button>
            )}
          </div>
        </aside>
      </div>

      {helpOpen ? (
        <div className="shortcut-pop panel" role="dialog" aria-label="Keyboard shortcuts">
          <p className="kicker">Keyboard</p>
          <ul>
            <li>← → or J / K · previous or next student</li>
            <li>0–9 · set the focused Mark</li>
            <li>↑ ↓ or Tab · move between criteria</li>
            <li>S · Sign off and open the next unsigned essay</li>
            <li>? · show or hide this list</li>
            <li>Esc · close</li>
          </ul>
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() => setHelpOpen(false)}
          >
            Close
          </button>
        </div>
      ) : null}
    </div>
  );
}
