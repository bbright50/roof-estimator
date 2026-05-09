/**
 * Pure-heuristic roof edge LF estimator.
 *
 * Inputs: per-segment slope-adjusted area + pitch from buildingInsights.
 * No DSM, no mask raster, no per-pixel work — just geometric shorthand.
 *
 * Method:
 *   1. For each segment, compute footprint area = slope_area · cos(pitch).
 *   2. Treat each segment as if it were a square. Its perimeter on the
 *      footprint is then 4·√(footprint_area). Sum across segments to get
 *      the "segment-perimeter budget" — interior shared edges contribute
 *      twice (once per segment), boundary edges contribute once.
 *   3. Treat the whole building as if it were a square. Its perimeter is
 *      4·√(total_footprint_area). This is the boundary (eave + rake).
 *   4. Interior edges (ridge + hip + valley) = (segmentBudget - boundary) / 2.
 *   5. Split boundary into eave/rake by segment count (more segments →
 *      more hip-dominant → smaller rake share). Empirical ladder.
 *   6. Split interior 85/15 between ridge+hip and valley — derived from the
 *      mean Reference-A breakdown across the 5 example properties.
 */

export interface HeuristicEdges {
  ridgeHip: number;
  valley: number;
  rake: number;
  eave: number;
  /** ridgeHip + valley + rake + eave */
  total: number;
  /** 4·√(total footprint area) — same as eave + rake */
  perimeter: number;
}

function eaveFraction(segmentCount: number): number {
  if (segmentCount <= 2) return 0.6;
  if (segmentCount <= 5) return 0.78;
  if (segmentCount <= 10) return 0.88;
  return 0.92;
}

function splitInterior(interiorFt: number): { ridgeHip: number; valley: number } {
  // 85/15 split — averaged from the 5-property reference set (Σ ridge+hip ≈
  // 5.7× Σ valley across Reference A line items).
  return { ridgeHip: interiorFt * 0.85, valley: interiorFt * 0.15 };
}

export function heuristicEdges(segments: Array<{ areaSqft: number; pitchDegrees: number }>): HeuristicEdges {
  if (segments.length === 0) {
    return { ridgeHip: 0, valley: 0, rake: 0, eave: 0, total: 0, perimeter: 0 };
  }
  const footprintAreas = segments.map(
    (s) => s.areaSqft * Math.cos((s.pitchDegrees * Math.PI) / 180),
  );
  const totalFootprintSqft = footprintAreas.reduce((sum, a) => sum + a, 0);

  const segmentBudget = footprintAreas.reduce((sum, a) => sum + 4 * Math.sqrt(a), 0);
  const perimeter = 4 * Math.sqrt(totalFootprintSqft);
  const interior = Math.max(0, (segmentBudget - perimeter) / 2);

  const eF = eaveFraction(segments.length);
  const eave = perimeter * eF;
  const rake = perimeter * (1 - eF);
  const { ridgeHip, valley } = splitInterior(interior);

  return {
    ridgeHip,
    valley,
    rake,
    eave,
    total: ridgeHip + valley + rake + eave,
    perimeter,
  };
}

/**
 * Hybrid: take the DSM-measured boundary perimeter (Checkpoint A — closest
 * thing we have to ground truth) and apply heuristic splits on top:
 *   - Eave/Rake split by segment count
 *   - Interior LF derived from segment-area budget vs DSM perimeter
 *   - Ridge+Hip / Valley split using the same 85/15 reference proportion
 *
 * This combines the strengths of both methods: the DSM perimeter is more
 * accurate than `4·√A` on the boundary, and the area-based interior estimate
 * is more *consistent* than the DSM-pixel-edge classifier (which under-
 * counts valleys due to Voronoi label misalignment).
 */
export function hybridEdges(
  segments: Array<{ areaSqft: number; pitchDegrees: number }>,
  dsmPerimeterFt: number,
): HeuristicEdges {
  if (segments.length === 0) {
    return { ridgeHip: 0, valley: 0, rake: 0, eave: 0, total: 0, perimeter: dsmPerimeterFt };
  }
  const footprintAreas = segments.map(
    (s) => s.areaSqft * Math.cos((s.pitchDegrees * Math.PI) / 180),
  );
  const segmentBudget = footprintAreas.reduce((sum, a) => sum + 4 * Math.sqrt(a), 0);
  const interior = Math.max(0, (segmentBudget - dsmPerimeterFt) / 2);

  const eF = eaveFraction(segments.length);
  const eave = dsmPerimeterFt * eF;
  const rake = dsmPerimeterFt * (1 - eF);
  const { ridgeHip, valley } = splitInterior(interior);

  return {
    ridgeHip,
    valley,
    rake,
    eave,
    total: ridgeHip + valley + rake + eave,
    perimeter: dsmPerimeterFt,
  };
}
