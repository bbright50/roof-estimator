import { env } from "../env.ts";
import type { RoofMeasurement } from "@roof/shared";

interface RoofSegmentStats {
  pitchDegrees: number;
  azimuthDegrees: number;
  stats: { areaMeters2: number };
}

interface BuildingInsightsResponse {
  imageryQuality?: "HIGH" | "MEDIUM" | "LOW";
  imageryDate?: { year: number; month: number; day?: number };
  center?: { latitude: number; longitude: number };
  boundingBox?: {
    ne: { latitude: number; longitude: number };
    sw: { latitude: number; longitude: number };
  };
  solarPotential?: {
    wholeRoofStats?: { areaMeters2: number };
    roofSegmentStats?: RoofSegmentStats[];
  };
}

const M2_TO_SQFT = 10.7639;

export class NoSolarCoverageError extends Error {
  constructor(message = "Roof imagery is unavailable for this address.") {
    super(message);
    this.name = "NoSolarCoverageError";
  }
}

export async function buildingInsights(
  lat: number,
  lng: number
): Promise<{ measurement: RoofMeasurement; raw: BuildingInsightsResponse }> {
  const url = new URL("https://solar.googleapis.com/v1/buildingInsights:findClosest");
  url.searchParams.set("location.latitude", String(lat));
  url.searchParams.set("location.longitude", String(lng));
  url.searchParams.set("requiredQuality", "LOW");
  url.searchParams.set("key", env.GOOGLE_SOLAR_KEY);

  const res = await fetch(url);
  if (res.status === 404) throw new NoSolarCoverageError();
  if (!res.ok) throw new Error(`Solar API HTTP ${res.status}: ${await res.text()}`);
  const body = (await res.json()) as BuildingInsightsResponse;

  const segs = body.solarPotential?.roofSegmentStats ?? [];
  if (segs.length === 0) throw new NoSolarCoverageError();

  const totalAreaM2 = body.solarPotential?.wholeRoofStats?.areaMeters2 ?? 0;
  const totalAreaSqft = totalAreaM2 * M2_TO_SQFT;
  const avgPitch =
    segs.reduce((sum, s) => sum + s.pitchDegrees * s.stats.areaMeters2, 0) /
    Math.max(1, segs.reduce((sum, s) => sum + s.stats.areaMeters2, 0));

  const segments = segs.map((s) => ({
    areaSqft: s.stats.areaMeters2 * M2_TO_SQFT,
    pitchDegrees: s.pitchDegrees,
    azimuthDegrees: s.azimuthDegrees,
  }));

  let imageryDate: string | undefined;
  if (body.imageryDate) {
    const yyyy = body.imageryDate.year;
    const mm = String(body.imageryDate.month).padStart(2, "0");
    const dd = String(body.imageryDate.day ?? 1).padStart(2, "0");
    imageryDate = `${yyyy}-${mm}-${dd}T00:00:00Z`;
  }

  const buildingCenter = body.center
    ? { lat: body.center.latitude, lng: body.center.longitude }
    : undefined;
  const buildingBoundingBox = body.boundingBox
    ? {
        ne: { lat: body.boundingBox.ne.latitude, lng: body.boundingBox.ne.longitude },
        sw: { lat: body.boundingBox.sw.latitude, lng: body.boundingBox.sw.longitude },
      }
    : undefined;

  return {
    measurement: {
      totalAreaSqft,
      avgPitchDegrees: avgPitch,
      segments,
      imageryQuality: body.imageryQuality ?? "MEDIUM",
      imageryDate,
      buildingCenter,
      buildingBoundingBox,
    },
    raw: body,
  };
}
