export function readCsrfToken(cookieHeader: string): string {
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed.startsWith("_csrf_token=")) continue;
    const raw = trimmed.slice("_csrf_token=".length);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return "";
}

export function canvasWriteHeaders(csrfToken: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (csrfToken) headers["X-CSRF-Token"] = csrfToken;
  return headers;
}

export function hasCustomMarginHeader(headers: Record<string, string>): boolean {
  return Object.keys(headers).some((key) => key.toLowerCase().startsWith("x-margin"));
}
