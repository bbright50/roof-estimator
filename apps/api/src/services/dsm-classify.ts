/**
 * Classify each pixel-edge of a labeled roof mask into one of:
 *
 *   ridge        — interior edge where two segments slope DOWN AWAY from
 *                  the line, ~180° apart in azimuth (line is local high)
 *   hip          — interior edge where two segments slope DOWN AWAY from
 *                  the line, ~90° apart in azimuth (line is local high,
 *                  but two perpendicular faces meet at it)
 *   valley       — interior edge where two segments slope DOWN TOWARD
 *                  the line (line is local low — water collects)
 *   eave         — building-boundary edge where the segment's downhill
 *                  azimuth points OUT through the edge (drains off here)
 *   rake         — building-boundary edge perpendicular to slope (gable end)
 *   step-flashing — building-boundary edge where the segment's downhill
 *                  azimuth points AWAY from the edge — typically where
 *                  a lower roof meets a higher wall
 *
 * The high/low test uses the DSM: compare the average elevation along the
 * edge to the elevation a few pixels perpendicular into each side. This
 * disambiguates ridge (high) vs valley (low) when the two segments'
 * azimuths are similar.
 */

import type { Raster } from "./dsm.ts";
import type { SegmentSeed } from "./dsm-edges.ts";
import { NO_LABEL } from "./dsm-edges.ts";

export type EdgeCategory =
  | "ridge"
  | "hip"
  | "valley"
  | "rake"
  | "eave"
  | "step-flashing"
  | "other";

export const EDGE_CATEGORIES: EdgeCategory[] = [
  "ridge",
  "hip",
  "valley",
  "rake",
  "eave",
  "step-flashing",
  "other",
];

export interface EdgeBreakdown {
  pixelEdgeCount: Record<EdgeCategory, number>;
  feet: Record<EdgeCategory, number>;
  totalFeet: number;
  /** Per-pixel-edge label, encoded as `y * 4w + x * 4 + side` where
   *  side ∈ {0 = east, 1 = south, 2 = west, 3 = north}. Only the east-
   *  and south-facing edges are populated; the other two are mirrors. */
  edgeLabels: Int8Array;
  /** Width of the raster, for decoding edgeLabels. */
  width: number;
  /** Height of the raster, for decoding edgeLabels. */
  height: number;
}

const M_TO_FT = 3.28084;

/** Smallest unsigned angle between two compass bearings, in [0, 180]. */
function angularDiff(a: number, b: number): number {
  const d = ((a - b) % 360 + 540) % 360 - 180;
  return Math.abs(d);
}

/** Read DSM safely; returns NaN if out of bounds or non-positive (no data). */
function dsmAt(dsm: Raster, x: number, y: number): number {
  if (x < 0 || x >= dsm.width || y < 0 || y >= dsm.height) return NaN;
  const v = dsm.data[y * dsm.width + x];
  return v > -1e6 ? v : NaN;
}

/**
 * Encode edge category as Int8 — used for downstream rendering.
 * 0 = no edge, 1 = ridge, 2 = hip, 3 = valley, 4 = rake, 5 = eave,
 * 6 = step-flashing, 7 = other.
 */
const CATEGORY_CODE: Record<EdgeCategory, number> = {
  ridge: 1,
  hip: 2,
  valley: 3,
  rake: 4,
  eave: 5,
  "step-flashing": 6,
  other: 7,
};
export const CODE_TO_CATEGORY: EdgeCategory[] = [
  "other", // 0 unused
  "ridge",
  "hip",
  "valley",
  "rake",
  "eave",
  "step-flashing",
  "other",
];

/**
 * Per-pixel local downhill compass bearing (0..360) computed from the DSM
 * via central differences. Pixels with no usable gradient (flat or off the
 * mask) get NaN.
 *
 * Geographic convention: bearing 0 = north, 90 = east, 180 = south, 270 =
 * west. Pixel-y increases southward, so the geographic ∂h/∂y has its sign
 * flipped relative to the raster index.
 */
/**
 * Step 1: compute the azimuth at every "deep interior" roof pixel using
 *         ±2-pixel central differences. The 5×5 sample footprint must be
 *         entirely on the building mask, which automatically excludes
 *         pixels near the boundary (where the DSM gradient is dominated
 *         by the wall drop, not the roof slope).
 *
 * Step 2: propagate those interior azimuths outward to the boundary
 *         pixels via a single-pass nearest-neighbor flood, so every roof
 *         pixel ends up with a meaningful local azimuth — even the ones
 *         right on the eave/rake.
 */
export function localDownhillAzimuth(dsm: Raster, mask: Raster): Float32Array {
  const w = dsm.width;
  const h = dsm.height;
  const azim = new Float32Array(w * h);
  azim.fill(NaN);
  const STEP = 2;

  // Step 1: deep-interior azimuth from ±STEP central differences.
  for (let y = STEP; y < h - STEP; y++) {
    for (let x = STEP; x < w - STEP; x++) {
      const idx = y * w + x;
      if (!mask.data[idx]) continue;
      // Require all four sample points + the center to be on roof.
      if (
        !mask.data[idx + STEP] ||
        !mask.data[idx - STEP] ||
        !mask.data[idx + STEP * w] ||
        !mask.data[idx - STEP * w]
      ) {
        continue;
      }
      const ze = dsm.data[idx + STEP];
      const zw = dsm.data[idx - STEP];
      const zs = dsm.data[idx + STEP * w];
      const zn = dsm.data[idx - STEP * w];
      if (ze < -1e6 || zw < -1e6 || zs < -1e6 || zn < -1e6) continue;
      const dzdx = (ze - zw) / (2 * STEP);
      const dzdy_pixel = (zs - zn) / (2 * STEP);
      const dzdy_geo = -dzdy_pixel;
      const downX = -dzdx;
      const downY = -dzdy_geo;
      const mag = Math.hypot(downX, downY);
      if (mag < 1e-6) continue;
      let bearing = (Math.atan2(downX, downY) * 180) / Math.PI;
      if (bearing < 0) bearing += 360;
      azim[idx] = bearing;
    }
  }

  // Step 2: propagate azimuth outward to the boundary pixels via a multi-pass
  //         dilation. Each pass, any roof pixel without an azimuth that has a
  //         roof neighbor with one inherits that neighbor's value. Repeat
  //         until no more changes (typically 2–4 passes for ±2 sampling).
  const queue: number[] = [];
  for (let pass = 0; pass < 8; pass++) {
    let changed = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (!mask.data[idx]) continue;
        if (Number.isFinite(azim[idx])) continue;
        // Look at 4-neighbors for any defined azimuth.
        const candidates: number[] = [];
        if (x > 0 && mask.data[idx - 1] && Number.isFinite(azim[idx - 1])) candidates.push(azim[idx - 1]);
        if (x < w - 1 && mask.data[idx + 1] && Number.isFinite(azim[idx + 1])) candidates.push(azim[idx + 1]);
        if (y > 0 && mask.data[idx - w] && Number.isFinite(azim[idx - w])) candidates.push(azim[idx - w]);
        if (y < h - 1 && mask.data[idx + w] && Number.isFinite(azim[idx + w])) candidates.push(azim[idx + w]);
        if (candidates.length === 0) continue;
        // Use the circular mean of candidate bearings.
        let sx = 0;
        let sy = 0;
        for (const b of candidates) {
          sx += Math.sin((b * Math.PI) / 180);
          sy += Math.cos((b * Math.PI) / 180);
        }
        let mean = (Math.atan2(sx, sy) * 180) / Math.PI;
        if (mean < 0) mean += 360;
        queue.push(idx, mean as unknown as number);
        changed++;
      }
    }
    // Apply queued updates in batch (don't mutate during scan).
    for (let i = 0; i < queue.length; i += 2) {
      azim[queue[i]] = queue[i + 1];
    }
    queue.length = 0;
    if (changed === 0) break;
  }

  return azim;
}

export function classifyEdges(
  mask: Raster,
  dsm: Raster,
  labels: Int16Array,
  segments: SegmentSeed[],
  options: { localAzimuth?: Float32Array } = {},
): EdgeBreakdown {
  const w = mask.width;
  const h = mask.height;
  if (dsm.width !== w || dsm.height !== h) {
    throw new Error(
      `DSM/mask grid mismatch: dsm=${dsm.width}×${dsm.height}, mask=${w}×${h}`,
    );
  }
  const groundMpp = mask.groundMpp;

  // Two slots per pixel (east-edge, south-edge).
  const edgeLabels = new Int8Array(w * h * 2);

  const counts: Record<EdgeCategory, number> = {
    ridge: 0,
    hip: 0,
    valley: 0,
    rake: 0,
    eave: 0,
    "step-flashing": 0,
    other: 0,
  };

  const localAzim = options.localAzimuth;

  /** Outward compass bearing for each of the four pixel-edge sides:
   *  +x → east (90°), -x → west (270°), +y → south (180°), -y → north (0°).
   *  Uses per-pixel DSM-gradient azimuth when available (more accurate than
   *  the segment-center azimuth for elongated/misclustered segments); falls
   *  back to the buildingInsights segment azimuth otherwise. */
  const classifyBoundary = (
    pixelIdx: number,
    segIdx: number,
    outwardBearing: number,
  ): EdgeCategory => {
    let azim = NaN;
    if (localAzim) azim = localAzim[pixelIdx];
    if (!Number.isFinite(azim)) {
      if (segIdx < 0 || segIdx >= segments.length) return "other";
      azim = segments[segIdx].azimuthDegrees;
    }
    const d = angularDiff(outwardBearing, azim);
    // Eave window narrower than rake: rakes are perpendicular to slope, but
    // small azimuth noise pulls many true rakes into 60-90° → bias toward
    // calling those rakes rather than eaves.
    if (d < 45) return "eave";
    if (d < 135) return "rake";
    return "step-flashing";
  };

  /** Classify an interior edge between segments A (current) and B (neighbor),
   *  given midpoint elevation and elevation samples 2 px perpendicular into
   *  each side ("outward from the edge"). */
  const classifyInterior = (
    segA: number,
    segB: number,
    edgeElev: number,
    elevA: number,
    elevB: number,
  ): EdgeCategory => {
    if (segA < 0 || segB < 0 || segA >= segments.length || segB >= segments.length) {
      return "other";
    }
    if (segA === segB) return "other";
    const a = segments[segA];
    const b = segments[segB];
    const dAzim = angularDiff(a.azimuthDegrees, b.azimuthDegrees);

    const isHigh =
      Number.isFinite(edgeElev) &&
      Number.isFinite(elevA) &&
      Number.isFinite(elevB) &&
      edgeElev > elevA &&
      edgeElev > elevB;
    const isLow =
      Number.isFinite(edgeElev) &&
      Number.isFinite(elevA) &&
      Number.isFinite(elevB) &&
      edgeElev < elevA &&
      edgeElev < elevB;

    if (isHigh) {
      if (dAzim >= 135) return "ridge";
      if (dAzim >= 45) return "hip";
      return "other";
    }
    if (isLow) {
      if (dAzim >= 45) return "valley";
      return "other";
    }
    // Mixed or noisy elevation comparison; fall back to azimuth alone.
    if (dAzim >= 135) return "ridge";
    if (dAzim >= 45) return "hip";
    return "other";
  };

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const idx = row + x;
      const isRoof = mask.data[idx] !== 0;
      const segHere = isRoof ? labels[idx] : NO_LABEL;

      // East-facing edge (between this pixel and (x+1, y)).
      if (x < w - 1) {
        const east = idx + 1;
        const isRoofE = mask.data[east] !== 0;
        let cat: EdgeCategory | null = null;
        if (isRoof && !isRoofE) {
          cat = classifyBoundary(idx, segHere, 90);
        } else if (!isRoof && isRoofE) {
          cat = classifyBoundary(east, labels[east], 270);
        } else if (isRoof && isRoofE) {
          const segE = labels[east];
          if (segHere !== segE && segHere !== NO_LABEL && segE !== NO_LABEL) {
            const edgeElev = (dsmAt(dsm, x, y) + dsmAt(dsm, x + 1, y)) / 2;
            const elevA = dsmAt(dsm, x - 2, y); // perpendicular into A (west)
            const elevB = dsmAt(dsm, x + 3, y); // perpendicular into B (east)
            cat = classifyInterior(segHere, segE, edgeElev, elevA, elevB);
          }
        }
        if (cat) {
          counts[cat]++;
          edgeLabels[idx * 2] = CATEGORY_CODE[cat];
        }
      }

      // South-facing edge (between this pixel and (x, y+1)).
      if (y < h - 1) {
        const south = idx + w;
        const isRoofS = mask.data[south] !== 0;
        let cat: EdgeCategory | null = null;
        if (isRoof && !isRoofS) {
          cat = classifyBoundary(idx, segHere, 180);
        } else if (!isRoof && isRoofS) {
          cat = classifyBoundary(south, labels[south], 0);
        } else if (isRoof && isRoofS) {
          const segS = labels[south];
          if (segHere !== segS && segHere !== NO_LABEL && segS !== NO_LABEL) {
            const edgeElev = (dsmAt(dsm, x, y) + dsmAt(dsm, x, y + 1)) / 2;
            const elevA = dsmAt(dsm, x, y - 2); // perpendicular into A (north)
            const elevB = dsmAt(dsm, x, y + 3); // perpendicular into B (south)
            cat = classifyInterior(segHere, segS, edgeElev, elevA, elevB);
          }
        }
        if (cat) {
          counts[cat]++;
          edgeLabels[idx * 2 + 1] = CATEGORY_CODE[cat];
        }
      }
    }
  }

  const feet: Record<EdgeCategory, number> = {
    ridge: 0,
    hip: 0,
    valley: 0,
    rake: 0,
    eave: 0,
    "step-flashing": 0,
    other: 0,
  };
  let totalFeet = 0;
  for (const c of EDGE_CATEGORIES) {
    feet[c] = counts[c] * groundMpp * M_TO_FT;
    totalFeet += feet[c];
  }

  return { pixelEdgeCount: counts, feet, totalFeet, edgeLabels, width: w, height: h };
}
