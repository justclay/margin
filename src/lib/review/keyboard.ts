export type ShortcutTarget = {
  tagName?: string;
  isContentEditable?: boolean;
};

export type ReviewShortcut =
  | { type: "prev" }
  | { type: "next" }
  | { type: "sign_off" }
  | { type: "help" }
  | { type: "criterion_prev" }
  | { type: "criterion_next" }
  | { type: "set_mark"; value: number }
  | { type: "dismiss" };

export function isTypingTarget(target: ShortcutTarget | null | undefined): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = (target.tagName ?? "").toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select";
}

export function reviewShortcut(input: {
  key: string;
  target?: ShortcutTarget | null;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
}): ReviewShortcut | null {
  if (input.metaKey || input.ctrlKey || input.altKey) return null;
  if (isTypingTarget(input.target)) return null;
  const key = input.key;
  if (key === "ArrowLeft" || key === "j" || key === "J") return { type: "prev" };
  if (key === "ArrowRight" || key === "k" || key === "K") return { type: "next" };
  if (key === "s" || key === "S") return { type: "sign_off" };
  if (key === "?") return { type: "help" };
  if (key === "Escape") return { type: "dismiss" };
  if (key === "ArrowUp") return { type: "criterion_prev" };
  if (key === "ArrowDown" || key === "Tab") return { type: "criterion_next" };
  if (/^[0-9]$/.test(key)) return { type: "set_mark", value: Number(key) };
  return null;
}

export function clampMark(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
