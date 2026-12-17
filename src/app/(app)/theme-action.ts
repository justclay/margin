"use server";

import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { parseTheme, THEME_COOKIE, themeCookieOptions } from "@/lib/auth/constants";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";

export async function saveTheme(theme: string) {
  const parsed = parseTheme(theme);
  if (!parsed) return;
  const user = await getCurrentUser();
  const jar = await cookies();
  jar.set(THEME_COOKIE, parsed, themeCookieOptions());
  if (!user) return;
  await getDb()
    .update(users)
    .set({ theme: parsed, updatedAt: new Date() })
    .where(eq(users.id, user.id));
}
