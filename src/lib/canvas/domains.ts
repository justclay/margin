const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "canvas.docker", "[::1]"]);

export const DEFAULT_CANVAS_DOMAIN = "canyons.instructure.com";

export function normalizeCanvasDomain(value: string): string {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return "";
  try {
    const url = trimmed.includes("://")
      ? new URL(trimmed)
      : new URL(`https://${trimmed}`);
    const host = url.hostname.replace(/\.$/, "");
    if (!host) return "";
    if (url.port && url.port !== "80" && url.port !== "443") {
      return `${host}:${url.port}`;
    }
    return host;
  } catch {
    return trimmed
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "")
      .replace(/\.$/, "");
  }
}

export function canvasOrigin(domain: string): string {
  const host = normalizeCanvasDomain(domain);
  if (!host) return "";
  const hostname = host.replace(/:\d+$/, "");
  const protocol = LOCAL_HOSTS.has(hostname) ? "http" : "https";
  return `${protocol}://${host}`;
}

export function parseDomainList(value: unknown): string[] {
  const raw = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[\n,]+/)
      : [];
  const seen = new Set<string>();
  const domains: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const domain = normalizeCanvasDomain(item);
    if (!domain || seen.has(domain)) continue;
    seen.add(domain);
    domains.push(domain);
  }
  return domains;
}

export function allowedCanvasDomains(input: {
  canvasDomain: string;
  canvasExtraDomains?: unknown;
}): string[] {
  const primary = normalizeCanvasDomain(input.canvasDomain) || DEFAULT_CANVAS_DOMAIN;
  const extras = parseDomainList(input.canvasExtraDomains).filter(
    (domain) => domain !== primary,
  );
  return [primary, ...extras];
}

export function domainIsAllowed(domain: string, allowed: string[]): boolean {
  const needle = normalizeCanvasDomain(domain);
  return Boolean(needle) && allowed.includes(needle);
}
