export interface DerivedInput {
  totalAreaSqft: number;
  segmentCount: number;
  segmentAreas: number[]; // per-segment areas in sqft
}

export interface DerivedQuantities {
  perimeterLf: number;
  eaveLf: number;
  valleyLf: number;
  ridgeLf: number;
  dripEdgeLf: number;
  iceWaterShieldLf: number;
}

export function derivedQuantities(input: DerivedInput): DerivedQuantities {
  const perimeterLf = 4 * Math.sqrt(input.totalAreaSqft);
  const eaveLf = perimeterLf * 0.5;
  const valleyLf = Math.max(0, input.segmentCount - 1) * 18;
  const ridgeLf = input.segmentAreas.reduce((sum, a) => sum + Math.sqrt(a), 0);
  return {
    perimeterLf,
    eaveLf,
    valleyLf,
    ridgeLf,
    dripEdgeLf: perimeterLf,
    iceWaterShieldLf: eaveLf + valleyLf,
  };
}
