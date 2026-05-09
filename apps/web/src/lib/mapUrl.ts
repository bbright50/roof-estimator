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
