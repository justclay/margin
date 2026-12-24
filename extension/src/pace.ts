export function returnDelayMs(
  random: () => number = Math.random,
  minMs = 1500,
  maxMs = 4000,
): number {
  if (maxMs <= 0 || minMs < 0) return 0;
  const span = Math.max(0, maxMs - minMs);
  return Math.round(minMs + random() * span);
}

export async function wait(ms: number): Promise<void> {
  if (ms <= 0) return;
  await new Promise((resolve) => setTimeout(resolve, ms));
}
