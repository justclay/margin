export function safeErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "Unknown error";
  return message
    .replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://[redacted]")
    .replace(/AIza[0-9A-Za-z\-_]{10,}/g, "[redacted]")
    .slice(0, 500);
}
