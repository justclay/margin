"use client";

import { useState } from "react";
import { THEME_COOKIE, themeCookieOptions, type ThemeName } from "@/lib/auth/constants";
import { saveTheme } from "@/app/(app)/theme-action";

export function ThemeSwitch({
  current,
  persist,
}: {
  current: ThemeName;
  persist: boolean;
}) {
  const [theme, setTheme] = useState<ThemeName>(current);

  async function choose(next: ThemeName) {
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${THEME_COOKIE}=${next}; Path=/; Max-Age=${themeCookieOptions().maxAge}; SameSite=Lax${secure}`;
    if (persist) await saveTheme(next);
  }

  return (
    <div className="segmented" role="group" aria-label="Appearance">
      <button type="button" aria-pressed={theme === "day"} onClick={() => choose("day")}>
        Day
      </button>
      <button
        type="button"
        aria-pressed={theme === "lamplight"}
        onClick={() => choose("lamplight")}
      >
        Lamplight
      </button>
    </div>
  );
}
