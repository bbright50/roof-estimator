export function pitchMultiplier(degrees: number): number {
  if (degrees <= 18) return 1.0;
  if (degrees <= 28) return 1.15;
  if (degrees <= 40) return 1.3;
  return 1.5;
}

export function wasteMultiplier(segmentCount: number): number {
  const segs = Math.max(0, segmentCount - 2);
  return 1 + (0.10 + 0.02 * segs);
}
