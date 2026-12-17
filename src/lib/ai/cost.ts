export function estimateCostUsd(
  tokensIn: number,
  tokensOut: number,
  rates: { inputPerMillion: number; outputPerMillion: number },
): number {
  const cost =
    (tokensIn / 1_000_000) * rates.inputPerMillion +
    (tokensOut / 1_000_000) * rates.outputPerMillion;
  return Math.round(cost * 1_000_000) / 1_000_000;
}
