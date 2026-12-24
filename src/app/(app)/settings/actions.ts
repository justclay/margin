"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth/current-user";
import { normalizeCanvasDomain, parseDomainList } from "@/lib/canvas/domains";
import { getDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import { issuePairingCode, revokeDevice } from "@/lib/extension/pairing";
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
  const domain = normalizeCanvasDomain(String(formData.get("canvasDomain") ?? ""));
  const extraDomains = parseDomainList(String(formData.get("canvasExtraDomains") ?? ""));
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
      canvasExtraDomains: extraDomains.filter(
        (item) => item !== (domain || current.canvasDomain),
      ),
      readingSize:
        String(formData.get("readingSize") ?? "") === "small" ||
        String(formData.get("readingSize") ?? "") === "large"
          ? String(formData.get("readingSize"))
          : "standard",
      readingFont: formData.get("readingClear") === "on" ? "clear" : "serif",
      breakNudges: formData.get("breakNudges") === "on",
      updatedAt: new Date(),
    })
    .where(eq(settings.id, SETTINGS_ID));

  redirect("/settings?saved=1");
}

export async function createPairingCodeAction(
  _previous: { error: string; code: string; expiresAt: string },
  formData: FormData,
): Promise<{ error: string; code: string; expiresAt: string }> {
  const user = await requireUser();
  try {
    const issued = await issuePairingCode({
      userId: user.id,
      label: String(formData.get("label") ?? "Chrome"),
    });
    return {
      error: "",
      code: issued.code,
      expiresAt: issued.expiresAt.toISOString(),
    };
  } catch {
    return { error: "Margin could not make a pairing code.", code: "", expiresAt: "" };
  }
}

export async function revokeDeviceAction(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (id) await revokeDevice({ userId: user.id, deviceId: id });
  redirect("/settings?saved=1");
}
