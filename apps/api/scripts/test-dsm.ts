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
  renderClassifiedEdgesPng,
  renderSegmentsPng,
  type SegmentSeed,
} from "../src/services/dsm-edges.ts";
import { classifyEdges, EDGE_CATEGORIES, localDownhillAzimuth } from "../src/services/dsm-classify.ts";
import { heuristicEdges, hybridEdges } from "../src/services/heuristic-edges.ts";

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

const M2_TO_SQFT = 10.7639;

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
if (!layers.maskUrl || !layers.dsmUrl) {
  console.error("dataLayers response missing maskUrl or dsmUrl");
  process.exit(1);
}

console.log(`Fetching mask + DSM rasters...`);
const [fullMask, dsm] = await Promise.all([
  fetchRaster(withKey(layers.maskUrl)),
  fetchRaster(withKey(layers.dsmUrl)),
]);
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

console.log(`\nClassifying edges...`);
const localAzimuth = localDownhillAzimuth(dsm, mask);
const edges = classifyEdges(mask, dsm, labels, seeds, { localAzimuth });
console.log(`  ${"Category".padEnd(16)} ${"px-edges".padStart(10)} ${"LF".padStart(8)}`);
for (const cat of EDGE_CATEGORIES) {
  console.log(
    `  ${cat.padEnd(16)} ${String(edges.pixelEdgeCount[cat]).padStart(10)} ${edges.feet[cat].toFixed(0).padStart(8)}`,
  );
}
console.log(`  ${"TOTAL".padEnd(16)} ${"".padStart(10)} ${edges.totalFeet.toFixed(0).padStart(8)}`);

const heuristicSegs = segs.map((s) => ({
  areaSqft: s.stats.areaMeters2 * M2_TO_SQFT,
  pitchDegrees: s.pitchDegrees,
}));
const heuristic = heuristicEdges(heuristicSegs);
const hybrid = hybridEdges(heuristicSegs, perim.perimeterFeet);

console.log(`\nMethod comparison (LF):`);
console.log(`  ${"Category".padEnd(12)} ${"DSM".padStart(7)} ${"Heuristic".padStart(10)} ${"Hybrid".padStart(8)}`);
const dsmRH = edges.feet.ridge + edges.feet.hip;
const dsmTotal = dsmRH + edges.feet.valley + edges.feet.rake + edges.feet.eave;
console.log(`  ${"ridge+hip".padEnd(12)} ${dsmRH.toFixed(0).padStart(7)} ${heuristic.ridgeHip.toFixed(0).padStart(10)} ${hybrid.ridgeHip.toFixed(0).padStart(8)}`);
console.log(`  ${"valley".padEnd(12)} ${edges.feet.valley.toFixed(0).padStart(7)} ${heuristic.valley.toFixed(0).padStart(10)} ${hybrid.valley.toFixed(0).padStart(8)}`);
console.log(`  ${"rake".padEnd(12)} ${edges.feet.rake.toFixed(0).padStart(7)} ${heuristic.rake.toFixed(0).padStart(10)} ${hybrid.rake.toFixed(0).padStart(8)}`);
console.log(`  ${"eave".padEnd(12)} ${edges.feet.eave.toFixed(0).padStart(7)} ${heuristic.eave.toFixed(0).padStart(10)} ${hybrid.eave.toFixed(0).padStart(8)}`);
console.log(`  ${"perimeter".padEnd(12)} ${perim.perimeterFeet.toFixed(0).padStart(7)} ${heuristic.perimeter.toFixed(0).padStart(10)} ${hybrid.perimeter.toFixed(0).padStart(8)}`);
console.log(`  ${"TOTAL".padEnd(12)} ${dsmTotal.toFixed(0).padStart(7)} ${heuristic.total.toFixed(0).padStart(10)} ${hybrid.total.toFixed(0).padStart(8)}`);

const segPath = `/tmp/dsm-${id.slice(0, 8)}.png`;
const edgePath = `/tmp/dsm-${id.slice(0, 8)}-edges.png`;
renderSegmentsPng(mask, labels, segPath, { highlightBoundary: true });
renderClassifiedEdgesPng(mask, labels, edges, edgePath);
console.log(`\nDebug PNGs:`);
console.log(`  Segments → ${segPath}`);
console.log(`  Edges    → ${edgePath}`);
const t1 = performance.now();
console.log(`Total: ${((t1 - t0) / 1000).toFixed(1)}s`);

process.exit(0);
