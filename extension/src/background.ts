import { loadState, originPattern, saveState } from "./storage";

chrome.runtime.onInstalled.addListener(() => {
  void syncSandboxScripts();
});

chrome.runtime.onStartup.addListener(() => {
  void syncSandboxScripts();
});

chrome.storage.onChanged.addListener(() => {
  void syncSandboxScripts();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  void handleMessage(message).then(sendResponse);
  return true;
});

async function handleMessage(message: { type?: string; payload?: unknown }) {
  if (message.type === "pair") return pair(message.payload);
  if (message.type === "me") return me();
  if (message.type === "unpair") return unpair();
  if (message.type === "pull") return pull(message.payload);
  if (message.type === "returnQueue") return returnQueue(message.payload);
  if (message.type === "returnStatus") return returnStatus(message.payload);
  if (message.type === "feedbackPdf") return feedbackPdf(message.payload);
  if (message.type === "state") return { ok: true, state: await loadState() };
  return { ok: false, error: "Unknown request." };
}

async function pair(payload: unknown) {
  const body = payload as { code?: string; label?: string; marginUrl?: string };
  const state = await loadState();
  const marginUrl = (body.marginUrl || state.marginUrl).replace(/\/$/, "");
  await ensureHost(marginUrl);
  const response = await fetch(`${marginUrl}/api/extension/pair`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: body.code ?? "", label: body.label || "Chrome" }),
  });
  const data = (await response.json()) as {
    ok?: boolean;
    error?: string;
    token?: string;
    user?: { name?: string; email?: string };
    canvasDomains?: string[];
  };
  if (!response.ok || !data.ok || !data.token) {
    return { ok: false, error: data.error || "Pairing failed." };
  }
  await saveState({
    marginUrl,
    token: data.token,
    userName: data.user?.name ?? null,
    userEmail: data.user?.email ?? null,
    canvasDomains: data.canvasDomains ?? state.canvasDomains,
  });
  return { ok: true, state: await loadState() };
}

async function me() {
  const state = await loadState();
  if (!state.token) return { ok: false, error: "Not paired." };
  const response = await fetch(`${state.marginUrl}/api/extension/me`, {
    headers: { Authorization: `Bearer ${state.token}` },
  });
  const data = (await response.json()) as {
    ok?: boolean;
    error?: string;
    user?: { name?: string; email?: string };
    canvasDomains?: string[];
  };
  if (!response.ok || !data.ok) {
    await saveState({ token: null, userName: null, userEmail: null });
    return { ok: false, error: data.error || "This pairing is no longer valid." };
  }
  await saveState({
    userName: data.user?.name ?? state.userName,
    userEmail: data.user?.email ?? state.userEmail,
    canvasDomains: data.canvasDomains ?? state.canvasDomains,
  });
  return { ok: true, state: await loadState() };
}

async function unpair() {
  const state = await loadState();
  if (state.token) {
    try {
      await fetch(`${state.marginUrl}/api/extension/unpair`, {
        method: "POST",
        headers: { Authorization: `Bearer ${state.token}` },
      });
    } catch {
      // Local disconnect still happens if Margin is unreachable.
    }
  }
  await saveState({ token: null, userName: null, userEmail: null });
  return { ok: true, state: await loadState() };
}

async function pull(payload: unknown) {
  const state = await loadState();
  if (!state.token) {
    return { ok: false, error: "Pair this browser with Margin first." };
  }
  await ensureHost(state.marginUrl);
  const response = await fetch(`${state.marginUrl}/api/extension/pull`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${state.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const data = (await response.json()) as { ok?: boolean; error?: string };
  if (response.status === 401) {
    await saveState({ token: null, userName: null, userEmail: null });
  }
  if (!response.ok || !data.ok) {
    return { ok: false, error: data.error || "Margin could not take this pull." };
  }
  return data;
}

async function returnQueue(payload: unknown) {
  const state = await loadState();
  if (!state.token) {
    return { ok: false, error: "Pair this browser with Margin first." };
  }
  const body = payload as {
    canvasDomain?: string;
    courseId?: string;
    assignmentId?: string;
    retryFailed?: boolean;
  };
  await ensureHost(state.marginUrl);
  const params = new URLSearchParams({
    canvasDomain: body.canvasDomain ?? "",
    courseId: body.courseId ?? "",
    assignmentId: body.assignmentId ?? "",
  });
  if (body.retryFailed) params.set("retry", "failed");
  const response = await fetch(
    `${state.marginUrl}/api/extension/return-queue?${params.toString()}`,
    { headers: { Authorization: `Bearer ${state.token}` } },
  );
  const data = (await response.json()) as { ok?: boolean; error?: string };
  if (response.status === 401) {
    await saveState({ token: null, userName: null, userEmail: null });
  }
  if (!response.ok || !data.ok) {
    return {
      ok: false,
      error: data.error || "Margin has no return queue for this assignment.",
    };
  }
  return data;
}

async function returnStatus(payload: unknown) {
  const state = await loadState();
  if (!state.token) {
    return { ok: false, error: "Pair this browser with Margin first." };
  }
  const body = payload as { stackId?: string };
  const response = await fetch(
    `${state.marginUrl}/api/extension/stacks/${body.stackId}/return-status`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${state.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
  );
  const data = (await response.json()) as { ok?: boolean; error?: string };
  if (!response.ok || !data.ok) {
    return {
      ok: false,
      error: data.error || "Margin could not save that return result.",
    };
  }
  return data;
}

async function feedbackPdf(payload: unknown) {
  const state = await loadState();
  if (!state.token) {
    return { ok: false, error: "Pair this browser with Margin first." };
  }
  const body = payload as { stackId?: string; submissionId?: string };
  const response = await fetch(
    `${state.marginUrl}/api/extension/stacks/${body.stackId}/feedback-pdf?submissionId=${body.submissionId ?? ""}`,
    { headers: { Authorization: `Bearer ${state.token}` } },
  );
  if (!response.ok) {
    return { ok: false, error: "The feedback PDF could not be made." };
  }
  const buffer = new Uint8Array(await response.arrayBuffer());
  return { ok: true, bytesBase64: bytesToBase64(buffer) };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function ensureHost(marginUrl: string) {
  try {
    const origin = new URL(marginUrl).origin + "/*";
    const granted = await chrome.permissions.contains({ origins: [origin] });
    if (!granted) await chrome.permissions.request({ origins: [origin] });
  } catch {
    // The popup asks for host access before pairing.
  }
}

async function syncSandboxScripts() {
  const state = await loadState();
  const existing = await chrome.scripting.getRegisteredContentScripts();
  const ours = existing.filter((script) => script.id.startsWith("margin-sandbox-"));
  if (ours.length > 0) {
    await chrome.scripting.unregisterContentScripts({
      ids: ours.map((script) => script.id),
    });
  }
  const domains = [...state.sandboxDomains, ...state.canvasDomains].filter(
    (domain) => domain !== "canyons.instructure.com",
  );
  for (const domain of domains) {
    const pattern = originPattern(domain);
    const allowed = await chrome.permissions.contains({ origins: [pattern] });
    if (!allowed) continue;
    await chrome.scripting.registerContentScripts([
      {
        id: `margin-sandbox-${domain.replace(/[^a-z0-9]+/gi, "-")}`,
        matches: [pattern],
        js: ["content.js"],
        css: ["content.css"],
        runAt: "document_idle",
      },
    ]);
  }
}
