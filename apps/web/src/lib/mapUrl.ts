/**
 * Build a Google Static Maps URL for the roof's satellite imagery.
 *
 * Requires the Static Maps API to be enabled on the same Google Cloud
 * project that owns VITE_GOOGLE_MAPS_KEY. (Geocoding alone isn't enough —
 * https://console.cloud.google.com/apis/library/static-maps-backend.googleapis.com)
 *
 * The key is exposed to the browser bundle. That's fine for Google Maps
 * keys *if* they're referrer-restricted in the Cloud Console. Without
 * referrer restrictions, anyone reading the page source can run up your
 * billing — restrict before going public.
 */
const KEY =
  (import.meta as { env?: { VITE_GOOGLE_MAPS_KEY?: string } }).env?.VITE_GOOGLE_MAPS_KEY ?? "";

export function staticSatelliteUrl(
  lat: number,
  lng: number,
  opts: { size?: string; zoom?: number; scale?: 1 | 2 } = {}
): string | null {
  if (!KEY) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const { size = "640x320", zoom = 21, scale = 2 } = opts;
  const params = new URLSearchParams({
    center: `${lat},${lng}`,
    zoom: String(zoom),
    size,
    maptype: "satellite",
    scale: String(scale),
    key: KEY,
  });
  return `https://maps.googleapis.com/maps/api/staticmap?${params.toString()}`;
}

/**
 * Build a Static Maps URL framed tightly on a building's bounding box.
 *
 * Centers on the bbox centroid (not the geocoded street address, which often
 * falls between houses). Computes the zoom level that makes the building fill
 * `fillFactor` of the image — defaults to 60%, leaving a thin border of
 * neighboring property visible for context.
 *
 * Falls back to plain center+zoom if no bbox is provided.
 */
export interface BoundingBoxLatLng {
  ne: { lat: number; lng: number };
  sw: { lat: number; lng: number };
}

export function framedSatelliteUrl(
  bbox: BoundingBoxLatLng | undefined,
  fallbackLat: number,
  fallbackLng: number,
  opts: { size?: string; scale?: 1 | 2; fillFactor?: number; minZoom?: number; maxZoom?: number } = {}
): string | null {
  const { size = "640x320", scale = 2, fillFactor = 0.6, minZoom = 18, maxZoom = 21 } = opts;

  if (!bbox) return staticSatelliteUrl(fallbackLat, fallbackLng, { size, scale });

  const centerLat = (bbox.ne.lat + bbox.sw.lat) / 2;
  const centerLng = (bbox.ne.lng + bbox.sw.lng) / 2;
  const widthDeg = Math.abs(bbox.ne.lng - bbox.sw.lng);
  const heightDeg = Math.abs(bbox.ne.lat - bbox.sw.lat);

  const [wPx, hPx] = size.split("x").map(Number);
  if (!Number.isFinite(wPx) || !Number.isFinite(hPx)) {
    return staticSatelliteUrl(centerLat, centerLng, { size, scale });
  }

  // Static Maps: at zoom z, world width = 256 * 2^z pixels.
  // 1° lng = (256 * 2^z * cos(lat)) / 360 px;  1° lat ≈ (256 * 2^z) / 360 px.
  const cosLat = Math.cos((centerLat * Math.PI) / 180);
  const zoomFitWidth = Math.log2((wPx * fillFactor * 360) / Math.max(widthDeg * 256 * cosLat, 1e-9));
  const zoomFitHeight = Math.log2((hPx * fillFactor * 360) / Math.max(heightDeg * 256, 1e-9));

  // Take the tighter of the two dimension fits, then ROUND.
  // With fillFactor=0.6, even rounding up keeps the building safely under 100%
  // of either dimension (max overflow at z=raw+0.5 is 60%×√2 ≈ 85%). So Math.round
  // gives the tightest framing that still guarantees the whole roof is visible.
  // Math.floor was over-conservative — values like 20.87 produced z=20 with way
  // too much horizontal context.
  const rawZoom = Math.min(zoomFitWidth, zoomFitHeight);
  const zoom = Math.max(minZoom, Math.min(maxZoom, Math.round(rawZoom)));

  return staticSatelliteUrl(centerLat, centerLng, { size, scale, zoom });
}
