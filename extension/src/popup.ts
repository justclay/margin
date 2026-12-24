import { DEFAULT_MARGIN_URL, loadState, originPattern, saveState } from "./storage";

const marginUrl = input("margin-url");
const code = input("pairing-code");
const label = input("device-label");
const sandbox = input("sandbox-domain");
const status = el("status");
const account = el("account");
const pairForm = el("pair-form");
const pairedPanel = el("paired-panel");

void refresh();

el("pair-button").addEventListener("click", () => {
  void pair();
});
el("unpair-button").addEventListener("click", () => {
  void unpair();
});
el("add-sandbox").addEventListener("click", () => {
  void addSandbox();
});

async function refresh() {
  const state = await loadState();
  marginUrl.value = state.marginUrl || DEFAULT_MARGIN_URL;
  const me = state.token
    ? ((await chrome.runtime.sendMessage({ type: "me" })) as {
        ok?: boolean;
        state?: typeof state;
        error?: string;
      })
    : { ok: false, state };
  const next = me.state ?? state;
  const paired = Boolean(next.token) && me.ok !== false;
  pairForm.hidden = paired;
  pairedPanel.hidden = !paired;
  account.textContent = paired
    ? `${next.userName ?? "Paired"}${next.userEmail ? ` · ${next.userEmail}` : ""}`
    : "Not paired";
  status.textContent = paired
    ? "This browser can pull essays into Margin."
    : me.error || "Enter a pairing code from Margin Settings.";
  renderSandboxes(next.sandboxDomains);
}

async function pair() {
  status.textContent = "Pairing…";
  const margin = marginUrl.value.trim() || DEFAULT_MARGIN_URL;
  await requestOrigin(margin);
  await saveState({ marginUrl: margin.replace(/\/$/, "") });
  const result = (await chrome.runtime.sendMessage({
    type: "pair",
    payload: {
      code: code.value,
      label: label.value || "Chrome",
      marginUrl: margin,
    },
  })) as { ok?: boolean; error?: string };
  if (!result.ok) {
    status.textContent = result.error || "Pairing failed.";
    return;
  }
  code.value = "";
  await refresh();
}

async function unpair() {
  await chrome.runtime.sendMessage({ type: "unpair" });
  await refresh();
}

async function addSandbox() {
  const domain = sandbox.value.trim();
  if (!domain) return;
  const pattern = originPattern(domain);
  const granted = await chrome.permissions.request({ origins: [pattern] });
  if (!granted) {
    status.textContent = "Chrome needs permission to read that Canvas site.";
    return;
  }
  const state = await loadState();
  const host = domain.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const sandboxDomains = [...new Set([...state.sandboxDomains, host])];
  await saveState({ sandboxDomains });
  sandbox.value = "";
  await refresh();
}

async function requestOrigin(margin: string) {
  try {
    const origin = new URL(margin).origin + "/*";
    await chrome.permissions.request({ origins: [origin] });
  } catch {
    status.textContent = "That Margin address is not a valid URL.";
  }
}

function renderSandboxes(domains: string[]) {
  const list = el("sandbox-list");
  list.replaceChildren();
  for (const domain of domains) {
    const item = document.createElement("li");
    item.textContent = domain;
    list.append(item);
  }
}

function el(id: string): HTMLElement {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node;
}

function input(id: string): HTMLInputElement {
  return el(id) as HTMLInputElement;
}
