export function safeErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "Unknown error";
  return message
    .replace(/(?:mysql|postgres(?:ql)?):\/\/\S+/gi, (match) =>
      match.toLowerCase().startsWith("mysql")
        ? "mysql://[redacted]"
        : "postgresql://[redacted]",
    )
    .replace(/AIza[0-9A-Za-z\-_]{10,}/g, "[redacted]")
    .slice(0, 500);
}
