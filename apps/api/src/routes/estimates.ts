import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { EstimateInputSchema } from "@roof/shared";
import { runPipeline } from "@roof/pipeline";
import { geocode, geocodeByPlaceId, extractZip } from "../services/geocode.ts";
import { buildingInsights, NoSolarCoverageError } from "../services/solar.ts";
import { measureEdges } from "../services/measure-edges.ts";
import { db, schema } from "../db.ts";
import { eventBus } from "./stream.ts";

interface RawSolarSegment {
  pitchDegrees: number;
  azimuthDegrees: number;
  center?: { latitude: number; longitude: number };
}

export const estimates = new Hono();

estimates.post("/api/estimates", async (c) => {
  const body = EstimateInputSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: "invalid input", issues: body.error.issues }, 400);

  const id = crypto.randomUUID();
  const t0 = performance.now();
  try {
    const result = await runPipeline(
      body.data,
      { geocode, geocodeByPlaceId, buildingInsights, extractZip },
      (e) => eventBus.emit(id, e)
    );
    const tPipe = performance.now();
    console.log(`[estimates] ${id.slice(0, 8)} pipeline=${(tPipe - t0).toFixed(0)}ms`);

    if (result.status === "ambiguous") {
      return c.json({ status: "ambiguous", candidates: result.candidates });
    }

    const e = result.estimate;
    await db.insert(schema.estimates).values({
      id,
      address: e.address,
      placeId: e.placeId,
      lat: String(e.lat),
      lng: String(e.lng),
      material: e.material,
      roofAreaSqft: String(e.measurement.totalAreaSqft),
      avgPitchDegrees: String(e.measurement.avgPitchDegrees),
      segmentCount: e.measurement.segments.length,
      imageryQuality: e.measurement.imageryQuality,
      solarApiRaw: e.solarRaw,
      edgeBreakdown: null,
      tiers: e.tiers,
      pricingTableVersion: e.pricingTableVersion,
      llmProvider: e.llmProvider,
      generatedAt: new Date(e.generatedAt),
    });

    // Fire-and-forget the DSM-based edge measurement so it doesn't block the
    // response. dataLayers can be slow when Solar API throttles; by running
    // this async we keep estimate-creation latency at the pre-edges baseline.
    // The column gets filled in ~2s later via UPDATE; TierDetail reads
    // whatever's there at fetch time.
    const rawSegs =
      ((e.solarRaw as { solarPotential?: { roofSegmentStats?: RawSolarSegment[] } })
        .solarPotential?.roofSegmentStats ?? []);
    measureEdges({
      lat: e.lat,
      lng: e.lng,
      segments: rawSegs.map((s) => ({
        centerLat: s.center?.latitude ?? e.lat,
        centerLng: s.center?.longitude ?? e.lng,
        pitchDegrees: s.pitchDegrees,
        azimuthDegrees: s.azimuthDegrees,
      })),
    })
      .then(async (eb) => {
        if (eb) {
          await db
            .update(schema.estimates)
            .set({ edgeBreakdown: eb })
            .where(eq(schema.estimates.id, id));
        }
      })
      .catch((err) => {
        console.warn("background measureEdges failed:", err instanceof Error ? err.message : err);
      });

    const tInsert = performance.now();
    console.log(`[estimates] ${id.slice(0, 8)} insert=${(tInsert - tPipe).toFixed(0)}ms total=${(tInsert - t0).toFixed(0)}ms`);

    return c.json({ status: "ok", id, slug: id }, 201);
  } catch (err) {
    if (err instanceof Error && err.message === "Address not found") {
      return c.json({ error: "address_not_found" }, 422);
    }
    if (err instanceof NoSolarCoverageError) return c.json({ error: "no_solar_coverage" }, 422);
    console.error(err);
    return c.json({ error: "pipeline_failed", detail: String(err) }, 500);
  }
});

estimates.get("/api/estimates/:id", async (c) => {
  const id = c.req.param("id");
  const rows = await db.select().from(schema.estimates).where(eq(schema.estimates.id, id));
  if (rows.length === 0) return c.json({ error: "not_found" }, 404);
  return c.json(rows[0]);
});
