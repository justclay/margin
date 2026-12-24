export function stackIsFinished(essays: { status: string }[]): boolean {
  return essays.length > 0 && essays.every((essay) => essay.status === "signed_off");
}

export function finishHeadline(count: number): string {
  if (count === 1) return "Stack finished. 1 essay off your plate — close the laptop.";
  return `Stack finished. ${count} essays off your plate — close the laptop.`;
}
