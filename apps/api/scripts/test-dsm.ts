/**
 * Checkpoint A test runner.
 *
 * Usage:
 *   bun run apps/api/scripts/test-dsm.ts <estimate-id>
 *
 * Pulls the property's lat/lng + roof segment stats from the DB, fetches
 * DSM+mask via Solar API dataLayers, labels mask pixels by nearest segment,
 * computes total mask perimeter (LF) and area (sqft), and writes a debug
 * PNG to /tmp/dsm-<id>.png.
 */

import { eq } from "drizzle-orm";
import * as fs from "node:fs";
import { db, schema } from "../src/db.ts";
import { fetchDataLayers, fetchRaster, withKey } from "../src/services/dsm.ts";
import {
  extractMainBuilding,
  labelByVoronoi,
  maskArea,
  maskPerimeter,
  renderSegmentsPng,
  type SegmentSeed,
} from "../src/services/dsm-edges.ts";

interface BuildingInsightsRaw {
  solarPotential?: {
    roofSegmentStats?: Array<{
      pitchDegrees: number;
      azimuthDegrees: number;
      stats: { areaMeters2: number };
      center?: { latitude: number; longitude: number };
    }>;
  };
}

const id = process.argv[2];
if (!id) {
  console.error("Usage: bun run apps/api/scripts/test-dsm.ts <estimate-id>");
  process.exit(1);
}

const t0 = performance.now();
const [row] = await db.select().from(schema.estimates).where(eq(schema.estimates.id, id));
if (!row) {
  console.error(`Estimate ${id} not found`);
  process.exit(1);
}
const lat = Number(row.lat);
const lng = Number(row.lng);
console.log(`Property: ${row.address}`);
console.log(`Lat/Lng:  ${lat.toFixed(6)}, ${lng.toFixed(6)}`);

const raw = row.solarApiRaw as BuildingInsightsRaw;
const segs = raw?.solarPotential?.roofSegmentStats ?? [];
console.log(`Segments (from buildingInsights): ${segs.length}`);

const seeds: SegmentSeed[] = segs.map((s, i) => ({
  index: i,
  centerLat: s.center?.latitude ?? lat,
  centerLng: s.center?.longitude ?? lng,
  azimuthDegrees: s.azimuthDegrees,
  pitchDegrees: s.pitchDegrees,
}));

console.log(`Fetching dataLayers...`);
const layers = await fetchDataLayers(lat, lng, 50, "HIGH");
console.log(`  imageryQuality: ${layers.imageryQuality ?? "(missing)"}`);
console.log(`  imageryDate:    ${layers.imageryDate ? `${layers.imageryDate.year}-${layers.imageryDate.month}` : "(missing)"}`);
if (!layers.maskUrl) {
  console.error("dataLayers response had no maskUrl");
  process.exit(1);
}

console.log(`Fetching mask raster...`);
const fullMask = await fetchRaster(withKey(layers.maskUrl));
console.log(`  Raster: ${fullMask.width} × ${fullMask.height}px @ ${fullMask.groundMpp.toFixed(3)} m/px — EPSG:${fullMask.epsg}`);
const fullArea = maskArea(fullMask);
console.log(`  Mask covers ${fullArea.pixelCount.toLocaleString()} px (${fullArea.sqFeet.toFixed(0)} sqft) — includes neighbors`);

console.log(`Extracting target building (CC flood-fill from property center)...`);
const mask = extractMainBuilding(fullMask, lat, lng);

console.log(`Labeling segments (Voronoi by center)...`);
const labels = labelByVoronoi(mask, seeds);

console.log(`Computing area + perimeter...`);
const area = maskArea(mask);
const perim = maskPerimeter(mask);
console.log(`  Mask pixels:    ${area.pixelCount.toLocaleString()}`);
console.log(`  Roof area:      ${area.sqFeet.toFixed(0)} sqft (${area.sqMeters.toFixed(0)} m²) — note: this is FOOTPRINT, not slope-adjusted`);
console.log(`  Edge count:     ${perim.pixelEdgeCount.toLocaleString()}`);
console.log(`  Perimeter:      ${perim.perimeterFeet.toFixed(0)} LF (${perim.perimeterMeters.toFixed(0)} m)`);

const outPath = `/tmp/dsm-${id.slice(0, 8)}.png`;
renderSegmentsPng(mask, labels, outPath, { highlightBoundary: true });
console.log(`Debug PNG → ${outPath}`);
const t1 = performance.now();
console.log(`Total: ${((t1 - t0) / 1000).toFixed(1)}s`);

process.exit(0);
