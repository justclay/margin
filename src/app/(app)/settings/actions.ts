"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth/current-user";
import { getDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import { ensureSettings, SETTINGS_ID } from "@/lib/settings";

export async function saveSettingsAction(formData: FormData) {
  await requireUser();
  const current = await ensureSettings();
  const alertRaw = String(formData.get("spendingAlert") ?? "").trim();
  const alert = alertRaw === "" ? null : Number(alertRaw);
  const spendingAlertUsd =
    alertRaw === ""
      ? null
      : alert != null && Number.isFinite(alert) && alert >= 0
        ? alert
        : current.spendingAlertUsd;
  const domain = String(formData.get("canvasDomain") ?? "")
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
  const model = String(formData.get("model") ?? "").trim();
  const voice = String(formData.get("voice") ?? "").trim();

  await getDb()
    .update(settings)
    .set({
      provider: "gemini",
      model: model || current.model,
      voice: voice || current.voice,
      spendingAlertUsd,
      nameVeil: formData.get("nameVeil") === "on",
      canvasDomain: domain || current.canvasDomain,
      updatedAt: new Date(),
    })
    .where(eq(settings.id, SETTINGS_ID));

  redirect("/settings?saved=1");
}
