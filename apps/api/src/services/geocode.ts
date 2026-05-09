import { env } from "../env.ts";
import type { GeocodeCandidate } from "@roof/shared";

interface GoogleGeocodingResult {
  formatted_address: string;
  place_id: string;
  geometry: { location: { lat: number; lng: number } };
  types?: string[];
}

interface GoogleGeocodingResponse {
  status: string;
  results: GoogleGeocodingResult[];
  error_message?: string;
}

export async function geocode(address: string): Promise<GeocodeCandidate[]> {
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("address", address);
  url.searchParams.set("key", env.GOOGLE_MAPS_KEY);
  url.searchParams.set("region", "us");

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Geocoding HTTP ${res.status}`);
  const body = (await res.json()) as GoogleGeocodingResponse;

  if (body.status === "ZERO_RESULTS") return [];
  if (body.status !== "OK") {
    throw new Error(`Geocoding API error: ${body.status} ${body.error_message ?? ""}`);
  }
  return body.results.map((r) => ({
    formattedAddress: r.formatted_address,
    placeId: r.place_id,
    lat: r.geometry.location.lat,
    lng: r.geometry.location.lng,
    types: r.types ?? [],
  }));
}

export async function geocodeByPlaceId(placeId: string): Promise<GeocodeCandidate | null> {
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("place_id", placeId);
  url.searchParams.set("key", env.GOOGLE_MAPS_KEY);

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Geocoding HTTP ${res.status}`);
  const body = (await res.json()) as GoogleGeocodingResponse;
  if (body.status !== "OK" || body.results.length === 0) return null;
  const r = body.results[0];
  return {
    formattedAddress: r.formatted_address,
    placeId: r.place_id,
    lat: r.geometry.location.lat,
    lng: r.geometry.location.lng,
    types: r.types ?? [],
  };
}

export function extractZip(formattedAddress: string): string | null {
  const m = formattedAddress.match(/\b[A-Z]{2}\s+(\d{5})(?:-\d{4})?\b/);
  return m ? m[1] : null;
}
