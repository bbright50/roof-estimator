import type { Estimate, EstimateInput, GeocodeCandidate } from "@roof/shared";

const BASE = (import.meta as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL ?? "http://localhost:3001";

export type CreateEstimateResponse =
  | { status: "ok"; id: string; slug: string }
  | { status: "ambiguous"; candidates: GeocodeCandidate[] }
  | { error: string };

export async function createEstimate(input: EstimateInput): Promise<CreateEstimateResponse> {
  const res = await fetch(`${BASE}/api/estimates`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (res.status === 422) {
    const body = (await res.json()) as { error?: string };
    return { error: body.error ?? "no_solar_coverage" };
  }
  return (await res.json()) as CreateEstimateResponse;
}

export async function getEstimate(id: string): Promise<Estimate | null> {
  const res = await fetch(`${BASE}/api/estimates/${id}`);
  if (!res.ok) return null;
  const row = (await res.json()) as Record<string, unknown>;
  return {
    id: row.id as string,
    createdAt: row.createdAt as string,
    address: row.address as string,
    placeId: (row.placeId as string) ?? null,
    lat: Number(row.lat),
    lng: Number(row.lng),
    material: row.material as Estimate["material"],
    measurement: (() => {
      const raw = row.solarApiRaw as {
        solarPotential?: { roofSegmentStats?: Array<{ pitchDegrees: number; azimuthDegrees: number; stats: { areaMeters2: number } }> };
        center?: { latitude: number; longitude: number };
        boundingBox?: { ne: { latitude: number; longitude: number }; sw: { latitude: number; longitude: number } };
      };
      return {
        totalAreaSqft: Number(row.roofAreaSqft),
        avgPitchDegrees: Number(row.avgPitchDegrees),
        segments: (raw?.solarPotential?.roofSegmentStats ?? []).map((s) => ({
          areaSqft: s.stats.areaMeters2 * 10.7639,
          pitchDegrees: s.pitchDegrees,
          azimuthDegrees: s.azimuthDegrees,
        })),
        imageryQuality: row.imageryQuality as "HIGH" | "MEDIUM" | "LOW",
        buildingCenter: raw?.center
          ? { lat: raw.center.latitude, lng: raw.center.longitude }
          : undefined,
        buildingBoundingBox: raw?.boundingBox
          ? {
              ne: { lat: raw.boundingBox.ne.latitude, lng: raw.boundingBox.ne.longitude },
              sw: { lat: raw.boundingBox.sw.latitude, lng: raw.boundingBox.sw.longitude },
            }
          : undefined,
      };
    })(),
    tiers: row.tiers as Estimate["tiers"],
    pricingTableVersion: row.pricingTableVersion as string,
    llmProvider: row.llmProvider as string,
    generatedAt: row.generatedAt as string,
  };
}

export function streamPipeline(id: string, onEvent: (e: { step: string; status: string; detail?: string }) => void): () => void {
  const es = new EventSource(`${BASE}/api/estimates/${id}/stream`);
  es.onmessage = (m) => {
    try {
      onEvent(JSON.parse(m.data));
    } catch {
      /* ignore */
    }
  };
  return () => es.close();
}
