"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import {
  parseTheme,
  SESSION_COOKIE,
  sessionCookieOptions,
  THEME_COOKIE,
  themeCookieOptions,
} from "@/lib/auth/constants";
import { login } from "@/lib/auth/login";
import { requestIp, requestUserAgent } from "@/lib/auth/request";
import { verifyTurnstile } from "@/lib/auth/turnstile";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { safeNextPath } from "@/lib/http/next-path";

export type SignInState = { error: string };

export async function signInAction(
  _state: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const token = String(formData.get("cf-turnstile-response") ?? "");
  const nextPath = safeNextPath(String(formData.get("from") ?? ""));
  const ip = await requestIp();

  const turnstile = await verifyTurnstile(token, ip);
  if (turnstile === "incomplete") {
    return {
      error:
        "Sign-in protection is only half set up. Both Turnstile keys need to be in the environment.",
    };
  }
  if (turnstile === "failed") {
    return { error: "The check didn’t go through. Please try once more." };
  }

  const result = await login({
    email,
    password,
    ip,
    userAgent: await requestUserAgent(),
  });
  if (!result.ok) return { error: result.message };

  const jar = await cookies();
  const cookieTheme = parseTheme(jar.get(THEME_COOKIE)?.value);
  let theme = result.user.theme;
  if (!theme && cookieTheme) {
    theme = cookieTheme;
    await getDb()
      .update(users)
      .set({ theme, updatedAt: new Date() })
      .where(eq(users.id, result.user.id));
  }

  jar.set(SESSION_COOKIE, result.token, sessionCookieOptions());
  if (theme) jar.set(THEME_COOKIE, theme, themeCookieOptions());
  redirect(nextPath);
}

export async function signOutAction() {
  redirect("/api/auth/sign-out");
}
