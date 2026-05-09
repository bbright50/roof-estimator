import { eq } from "drizzle-orm";
import { db, schema } from "../src/db.ts";
import { measureEdges } from "../src/services/measure-edges.ts";

const ids = process.argv.slice(2);
if (ids.length === 0) {
  console.error("Usage: bun run apps/api/scripts/verify-measure-edges.ts <id> [id...]");
  process.exit(1);
}
for (const id of ids) {
  const [row] = await db.select().from(schema.estimates).where(eq(schema.estimates.id, id));
  if (!row) {
    console.warn(`${id.slice(0, 8)}: not found`);
    continue;
  }
  const raw = row.solarApiRaw as { solarPotential?: { roofSegmentStats?: Array<{ pitchDegrees: number; azimuthDegrees: number; center?: { latitude: number; longitude: number } }> } };
  const segs = raw.solarPotential?.roofSegmentStats ?? [];
  const t0 = performance.now();
  const eb = await measureEdges({
    lat: Number(row.lat),
    lng: Number(row.lng),
    segments: segs.map((s) => ({
      centerLat: s.center?.latitude ?? Number(row.lat),
      centerLng: s.center?.longitude ?? Number(row.lng),
      pitchDegrees: s.pitchDegrees,
      azimuthDegrees: s.azimuthDegrees,
    })),
  });
  await db.update(schema.estimates).set({ edgeBreakdown: eb }).where(eq(schema.estimates.id, id));
  console.log(
    `${id.slice(0, 8)} (${row.address}) — ${(performance.now() - t0).toFixed(0)}ms — total ${eb?.totalLf} LF`,
  );
}
process.exit(0);
