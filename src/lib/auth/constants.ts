export const SESSION_COOKIE = "margin_session";
export const THEME_COOKIE = "margin_theme";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
export const SESSION_TTL_MS = SESSION_MAX_AGE_SECONDS * 1000;
export const SLIDE_AFTER_MS = 60 * 60 * 1000;
export const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
export const EMAIL_FAILURE_LIMIT = 5;
export const IP_FAILURE_LIMIT = 20;

export type ThemeName = "day" | "lamplight";

export function parseTheme(value: string | null | undefined): ThemeName | null {
  if (value === "day" || value === "lamplight") return value;
  return null;
}

export function sessionCookieOptions() {
  return {
    httpOnly: true as const,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

export function themeCookieOptions() {
  return {
    httpOnly: false as const,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  };
}
