/**
 * Production wrapper around the Checkpoint A/B DSM pipeline. Returns an
 * EdgeBreakdown for the property at (lat, lng) using its buildingInsights
 * roof segments as Voronoi seeds.
 *
 *   totalLf     ← sum of every classified roof edge (boundary + interior)
 *   perimeterLf ← mask perimeter (equals eaveLf + rakeLf)
 *   eaveLf      ← DSM eave classification
 *   rakeLf      ← perimeterLf − eaveLf
 *   interior    ← totalLf − perimeterLf
 *   ridgeHipLf  ← interior × 0.85   (empirical Ref-A proportion)
 *   valleyLf    ← interior × 0.15
 *
 * The 85/15 interior split avoids shipping the noisy per-pixel valley count
 * (under-reads by 50–80% because Voronoi segment boundaries don't align with
 * actual valley lines in the DSM). The interior *total* is solid; only the
 * ridge/hip-vs-valley breakdown comes from the prior.
 *
 * Returns null on failure — dataLayers can return 404 for properties without
 * imagery coverage. Callers should display the area + pitch normally and
 * omit the line-item section when null.
 */

import type { EdgeBreakdown } from "@roof/shared";
import { fetchDataLayers, fetchRaster, withKey } from "./dsm.ts";
import {
  extractMainBuilding,
  labelByVoronoi,
  maskPerimeter,
  type SegmentSeed,
} from "./dsm-edges.ts";
import { classifyEdges, localDownhillAzimuth } from "./dsm-classify.ts";

const RIDGEHIP_INTERIOR_FRAC = 0.85;

export interface MeasureEdgesInput {
  lat: number;
  lng: number;
  segments: Array<{
    centerLat: number;
    centerLng: number;
    pitchDegrees: number;
    azimuthDegrees: number;
  }>;
}

export async function measureEdges(input: MeasureEdgesInput): Promise<EdgeBreakdown | null> {
  try {
    const layers = await fetchDataLayers(input.lat, input.lng, 50, "HIGH");
    if (!layers.maskUrl || !layers.dsmUrl) return null;

    const [fullMask, dsm] = await Promise.all([
      fetchRaster(withKey(layers.maskUrl)),
      fetchRaster(withKey(layers.dsmUrl)),
    ]);

    const mask = extractMainBuilding(fullMask, input.lat, input.lng);
    const seeds: SegmentSeed[] = input.segments.map((s, i) => ({
      index: i,
      centerLat: s.centerLat,
      centerLng: s.centerLng,
      azimuthDegrees: s.azimuthDegrees,
      pitchDegrees: s.pitchDegrees,
    }));
    const labels = labelByVoronoi(mask, seeds);
    const localAzimuth = localDownhillAzimuth(dsm, mask);
    const edges = classifyEdges(mask, dsm, labels, seeds, { localAzimuth });
    const perim = maskPerimeter(mask);

    const totalLf = Object.values(edges.feet).reduce((sum, v) => sum + v, 0);
    const perimeterLf = perim.perimeterFeet;
    const eaveLf = edges.feet.eave;
    const rakeLf = Math.max(0, perimeterLf - eaveLf);
    const interiorLf = Math.max(0, totalLf - perimeterLf);
    const ridgeHipLf = interiorLf * RIDGEHIP_INTERIOR_FRAC;
    const valleyLf = interiorLf * (1 - RIDGEHIP_INTERIOR_FRAC);

    return {
      totalLf: Math.round(totalLf),
      perimeterLf: Math.round(perimeterLf),
      eaveLf: Math.round(eaveLf),
      rakeLf: Math.round(rakeLf),
      ridgeHipLf: Math.round(ridgeHipLf),
      valleyLf: Math.round(valleyLf),
    };
  } catch (err) {
    console.warn("measureEdges failed:", err instanceof Error ? err.message : err);
    return null;
  }
}
