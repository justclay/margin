export function roundPoints(value: number): number {
  return Math.round(value * 100) / 100;
}

export function sumFinalMarks(marks: { finalMark: number | null }[]): number | null {
  const scored = marks.filter(
    (mark) => mark.finalMark != null && Number.isFinite(mark.finalMark),
  );
  if (scored.length === 0) return null;
  return roundPoints(scored.reduce((sum, mark) => sum + (mark.finalMark ?? 0), 0));
}

export function pointBounds(criterion: {
  points: number;
  levels: { points: number }[];
}): { min: number; max: number } {
  const levelPoints = criterion.levels
    .map((level) => level.points)
    .filter((points) => Number.isFinite(points));
  const max = Math.max(criterion.points, ...levelPoints, 0);
  const min = levelPoints.length > 0 ? Math.min(...levelPoints) : 0;
  return { min: roundPoints(Math.min(min, max)), max: roundPoints(max) };
}
