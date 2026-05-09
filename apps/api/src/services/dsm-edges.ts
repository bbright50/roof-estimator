/**
 * Per-pixel segment labeling, mask perimeter measurement, and debug rendering
 * for the DSM/mask rasters from Solar API dataLayers.
 *
 * Coordinate system: rasters are EPSG:3857. Segment centers from
 * buildingInsights are WGS84 — convert to 3857 before nearest-center lookup.
 *
 * Perimeter: counts mask 4-connected boundary pixel-edges and converts to feet
 * via groundMpp. No staircase correction is applied at this stage; expect a
 * ~10-15% overestimate vs smooth-curve ground truth, which we'll calibrate
 * once we have data on real properties.
 */

import { PNG } from "pngjs";
import * as fs from "node:fs";
import { latLngToPixel, wgs84ToRasterCrs, type Raster } from "./dsm.ts";
import { CODE_TO_CATEGORY, type EdgeBreakdown } from "./dsm-classify.ts";

const EDGE_COLOR: Record<string, [number, number, number]> = {
  ridge: [255, 255, 255],
  hip: [0, 255, 255],
  valley: [50, 100, 255],
  rake: [255, 220, 0],
  eave: [0, 255, 100],
  "step-flashing": [255, 50, 50],
  other: [200, 0, 200],
};

export function renderClassifiedEdgesPng(
  mask: Raster,
  labels: Int16Array,
  edges: EdgeBreakdown,
  outPath: string,
): void {
  const w = mask.width;
  const h = mask.height;
  const png = new PNG({ width: w, height: h });
  // Pass 1: paint segment-colored mask, dimmed.
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      const i = rowOff + x;
      const o = i * 4;
      if (!mask.data[i]) {
        png.data[o] = 14;
        png.data[o + 1] = 14;
        png.data[o + 2] = 18;
        png.data[o + 3] = 255;
        continue;
      }
      const lbl = labels[i];
      const seg = lbl >= 0 ? SEGMENT_PALETTE[lbl % SEGMENT_PALETTE.length] : [120, 120, 120];
      // Dim the segment fill so the edges pop.
      png.data[o] = Math.round(seg[0] * 0.45);
      png.data[o + 1] = Math.round(seg[1] * 0.45);
      png.data[o + 2] = Math.round(seg[2] * 0.45);
      png.data[o + 3] = 255;
    }
  }
  // Pass 2: paint each classified edge by writing the color onto BOTH
  // adjacent pixels — gives a 2-px-wide line that's easier to read.
  const paint = (x: number, y: number, color: [number, number, number]) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const o = (y * w + x) * 4;
    png.data[o] = color[0];
    png.data[o + 1] = color[1];
    png.data[o + 2] = color[2];
    png.data[o + 3] = 255;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const eIdx = (y * w + x) * 2;
      const eastCode = edges.edgeLabels[eIdx];
      if (eastCode) {
        const cat = CODE_TO_CATEGORY[eastCode];
        const c = EDGE_COLOR[cat];
        paint(x, y, c);
        paint(x + 1, y, c);
      }
      const southCode = edges.edgeLabels[eIdx + 1];
      if (southCode) {
        const cat = CODE_TO_CATEGORY[southCode];
        const c = EDGE_COLOR[cat];
        paint(x, y, c);
        paint(x, y + 1, c);
      }
    }
  }
  fs.writeFileSync(outPath, PNG.sync.write(png));
}

export interface SegmentSeed {
  /** Index in the original buildingInsights segment array. */
  index: number;
  centerLat: number;
  centerLng: number;
  azimuthDegrees: number;
  pitchDegrees: number;
}

export const NO_LABEL = -1;

/**
 * The Solar API mask raster includes every building in the requested radius —
 * neighboring houses, garages, sheds, etc. Extract the single connected
 * component that contains the property center, returning a fresh mask with
 * everything else zeroed out.
 *
 * Strategy: project (centerLat, centerLng) into pixel space; if that pixel is
 * outside the mask, search outward in a small spiral for the nearest mask=1
 * pixel. Then BFS flood-fill (4-connected) from that seed to capture the
 * whole building. Returns a new Raster sharing geo metadata with the input.
 */
export function extractMainBuilding(mask: Raster, centerLat: number, centerLng: number): Raster {
  const w = mask.width;
  const h = mask.height;
  const seedPx = latLngToPixel(mask, centerLat, centerLng);
  const seedX = Math.round(seedPx.x);
  const seedY = Math.round(seedPx.y);

  let sx = -1;
  let sy = -1;
  const inBounds = (x: number, y: number) => x >= 0 && x < w && y >= 0 && y < h;
  if (inBounds(seedX, seedY) && mask.data[seedY * w + seedX]) {
    sx = seedX;
    sy = seedY;
  } else {
    // Spiral outward to find the nearest mask=1 pixel.
    const maxR = Math.max(w, h);
    outer: for (let r = 1; r < maxR; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = seedX + dx;
          const y = seedY + dy;
          if (inBounds(x, y) && mask.data[y * w + x]) {
            sx = x;
            sy = y;
            break outer;
          }
        }
      }
    }
  }
  const out = new Uint8Array(mask.data.length);
  if (sx < 0) return { ...mask, data: out };

  // BFS flood-fill (4-connected).
  const stack: number[] = [sy * w + sx];
  out[sy * w + sx] = 1;
  while (stack.length) {
    const idx = stack.pop()!;
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) {
      const n = idx - 1;
      if (mask.data[n] && !out[n]) {
        out[n] = 1;
        stack.push(n);
      }
    }
    if (x < w - 1) {
      const n = idx + 1;
      if (mask.data[n] && !out[n]) {
        out[n] = 1;
        stack.push(n);
      }
    }
    if (y > 0) {
      const n = idx - w;
      if (mask.data[n] && !out[n]) {
        out[n] = 1;
        stack.push(n);
      }
    }
    if (y < h - 1) {
      const n = idx + w;
      if (mask.data[n] && !out[n]) {
        out[n] = 1;
        stack.push(n);
      }
    }
  }
  return { ...mask, data: out };
}

/**
 * Voronoi labeling: every mask=1 pixel is assigned to the segment whose
 * center (in EPSG:3857) is nearest. Approximate but cheap; refine later
 * with DSM-gradient (azimuth, pitch) clustering.
 */
export function labelByVoronoi(mask: Raster, segments: SegmentSeed[]): Int16Array {
  const labels = new Int16Array(mask.data.length);
  labels.fill(NO_LABEL);
  if (segments.length === 0) return labels;
  const segXY = segments.map((s) => wgs84ToRasterCrs(mask, s.centerLat, s.centerLng));
  const [west, south, east, north] = mask.bboxProj;
  const w = mask.width;
  const h = mask.height;
  const dxPerPixel = (east - west) / w;
  const dyPerPixel = (north - south) / h;
  for (let y = 0; y < h; y++) {
    const py = north - dyPerPixel * (y + 0.5);
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      if (!mask.data[rowOff + x]) continue;
      const px = west + dxPerPixel * (x + 0.5);
      let best = NO_LABEL;
      let bestDist = Infinity;
      for (let s = 0; s < segXY.length; s++) {
        const dx = px - segXY[s].x;
        const dy = py - segXY[s].y;
        const d = dx * dx + dy * dy;
        if (d < bestDist) {
          bestDist = d;
          best = s;
        }
      }
      labels[rowOff + x] = best;
    }
  }
  return labels;
}

export interface PerimeterResult {
  pixelEdgeCount: number;
  perimeterMeters: number;
  perimeterFeet: number;
}

/** Counts mask boundary pixel-edges. Each side of a mask=1 pixel that abuts a
 *  mask=0 pixel (or the raster edge) counts as one pixel-side worth of edge. */
export function maskPerimeter(mask: Raster): PerimeterResult {
  const w = mask.width;
  const h = mask.height;
  let edges = 0;
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      if (!mask.data[rowOff + x]) continue;
      if (x === 0 || !mask.data[rowOff + x - 1]) edges++;
      if (x === w - 1 || !mask.data[rowOff + x + 1]) edges++;
      if (y === 0 || !mask.data[rowOff - w + x]) edges++;
      if (y === h - 1 || !mask.data[rowOff + w + x]) edges++;
    }
  }
  const perimeterMeters = edges * mask.groundMpp;
  return {
    pixelEdgeCount: edges,
    perimeterMeters,
    perimeterFeet: perimeterMeters * 3.28084,
  };
}

/** Sums mask area in square feet by counting mask=1 pixels × ground area per pixel. */
export function maskArea(mask: Raster): { sqMeters: number; sqFeet: number; pixelCount: number } {
  let count = 0;
  for (let i = 0; i < mask.data.length; i++) if (mask.data[i]) count++;
  const sqMeters = count * mask.groundMpp * mask.groundMpp;
  return { pixelCount: count, sqMeters, sqFeet: sqMeters * 10.7639 };
}

const SEGMENT_PALETTE: [number, number, number][] = [
  [231, 76, 60],
  [52, 152, 219],
  [46, 204, 113],
  [241, 196, 15],
  [155, 89, 182],
  [26, 188, 156],
  [230, 126, 34],
  [149, 165, 166],
  [192, 57, 43],
  [41, 128, 185],
  [39, 174, 96],
  [243, 156, 18],
  [142, 68, 173],
  [22, 160, 133],
  [211, 84, 0],
  [127, 140, 141],
  [255, 121, 121],
  [108, 92, 231],
  [0, 184, 148],
  [253, 203, 110],
];

/** Render mask + segment labels to a PNG. mask=0 → black; labeled pixels → palette color. */
export function renderSegmentsPng(
  mask: Raster,
  labels: Int16Array,
  outPath: string,
  options: { highlightBoundary?: boolean } = {},
): void {
  const w = mask.width;
  const h = mask.height;
  const png = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      const i = rowOff + x;
      const o = i * 4;
      if (!mask.data[i]) {
        png.data[o] = 18;
        png.data[o + 1] = 18;
        png.data[o + 2] = 22;
        png.data[o + 3] = 255;
        continue;
      }
      const lbl = labels[i];
      const color =
        lbl >= 0 ? SEGMENT_PALETTE[lbl % SEGMENT_PALETTE.length] : [200, 200, 200];
      png.data[o] = color[0];
      png.data[o + 1] = color[1];
      png.data[o + 2] = color[2];
      png.data[o + 3] = 255;
    }
  }
  if (options.highlightBoundary) {
    for (let y = 0; y < h; y++) {
      const rowOff = y * w;
      for (let x = 0; x < w; x++) {
        if (!mask.data[rowOff + x]) continue;
        const exposed =
          x === 0 ||
          !mask.data[rowOff + x - 1] ||
          x === w - 1 ||
          !mask.data[rowOff + x + 1] ||
          y === 0 ||
          !mask.data[rowOff - w + x] ||
          y === h - 1 ||
          !mask.data[rowOff + w + x];
        if (exposed) {
          const o = (rowOff + x) * 4;
          png.data[o] = 255;
          png.data[o + 1] = 255;
          png.data[o + 2] = 255;
          png.data[o + 3] = 255;
        }
      }
    }
  }
  fs.writeFileSync(outPath, PNG.sync.write(png));
}
