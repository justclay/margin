import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import { geminiModel } from "@/lib/env";

export const DEFAULT_VOICE =
  "Clear, specific, and kind. Sound like a teacher leaving notes in the margin, not a score being announced.";

export const SETTINGS_ID = "app";

export async function ensureSettings() {
  const db = getDb();
  const existing = await db
    .select()
    .from(settings)
    .where(eq(settings.id, SETTINGS_ID))
    .limit(1);
  if (existing[0]) return existing[0];
  await db.insert(settings).values({
    id: SETTINGS_ID,
    provider: "gemini",
    model: geminiModel(),
    voice: DEFAULT_VOICE,
    spendingAlertUsd: 5,
    nameVeil: true,
    canvasDomain: "canyons.instructure.com",
    canvasExtraDomains: [],
    readingSize: "standard",
    readingFont: "serif",
    breakNudges: false,
  });
  const [created] = await db
    .select()
    .from(settings)
    .where(eq(settings.id, SETTINGS_ID))
    .limit(1);
  if (!created) throw new Error("Could not save desk settings.");
  return created;
}
