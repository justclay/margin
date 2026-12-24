export const DEFAULT_MARGIN_URL = "https://hollow-briars.1wp.site";

export type ExtensionState = {
  marginUrl: string;
  token: string | null;
  userName: string | null;
  userEmail: string | null;
  canvasDomains: string[];
  sandboxDomains: string[];
};

const DEFAULT_STATE: ExtensionState = {
  marginUrl: DEFAULT_MARGIN_URL,
  token: null,
  userName: null,
  userEmail: null,
  canvasDomains: ["canyons.instructure.com"],
  sandboxDomains: [],
};

export async function loadState(): Promise<ExtensionState> {
  const stored = await chrome.storage.local.get(DEFAULT_STATE);
  return {
    marginUrl: String(stored.marginUrl || DEFAULT_MARGIN_URL).replace(/\/$/, ""),
    token: stored.token ? String(stored.token) : null,
    userName: stored.userName ? String(stored.userName) : null,
    userEmail: stored.userEmail ? String(stored.userEmail) : null,
    canvasDomains: Array.isArray(stored.canvasDomains)
      ? stored.canvasDomains.map(String)
      : DEFAULT_STATE.canvasDomains,
    sandboxDomains: Array.isArray(stored.sandboxDomains)
      ? stored.sandboxDomains.map(String)
      : [],
  };
}

export async function saveState(patch: Partial<ExtensionState>): Promise<ExtensionState> {
  await chrome.storage.local.set(patch);
  return loadState();
}

export function originPattern(domain: string): string {
  const host = domain.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const hostname = host.replace(/:\d+$/, "");
  const local =
    hostname === "localhost" || hostname === "127.0.0.1" || hostname === "canvas.docker";
  return `${local ? "http" : "https"}://${host}/*`;
}
