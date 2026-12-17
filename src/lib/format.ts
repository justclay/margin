export function formatPoints(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return "$0.00";
  if (Math.abs(value) < 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toFixed(2)}`;
}

export function formatCost(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "$0.00";
  return formatUsd(value);
}

export function runKindLabel(kind: string): string {
  if (kind === "first_pass") return "First pass";
  if (kind === "fair_copy") return "Fair copy";
  if (kind === "rubric_parse") return "Rubric";
  return kind;
}

export function greetingForHour(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function hourInTimeZone(date: Date, timeZone: string): number {
  const hour = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    hourCycle: "h23",
  })
    .formatToParts(date)
    .find((part) => part.type === "hour")?.value;
  return Number(hour ?? "0");
}

export function firstName(name: string): string {
  const [first] = name.trim().split(/\s+/);
  return first || name.trim() || "there";
}

export function sourceLabel(source: string): string {
  if (source === "starter") return "Starter";
  if (source === "canvas") return "From Canvas";
  return "Your rubric";
}

export function formatWhen(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}
