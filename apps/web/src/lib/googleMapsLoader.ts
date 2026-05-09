/**
 * Singleton loader for the Google Maps JS API (with Places library).
 * Injects the script tag once on first call; subsequent calls return the
 * cached promise so the API isn't re-loaded.
 *
 * Requires:
 *   - VITE_GOOGLE_MAPS_KEY env var
 *   - Places API enabled on the Cloud project owning that key
 */
const KEY =
  (import.meta as { env?: { VITE_GOOGLE_MAPS_KEY?: string } }).env?.VITE_GOOGLE_MAPS_KEY ?? "";

interface GoogleMapsGlobal {
  maps?: {
    places?: unknown;
    event?: unknown;
    importLibrary?: (name: string) => Promise<unknown>;
  };
}

let loadPromise: Promise<void> | null = null;

export function loadGoogleMaps(): Promise<void> {
  if (loadPromise) return loadPromise;
  if (!KEY) {
    return Promise.reject(new Error("VITE_GOOGLE_MAPS_KEY not set"));
  }

  loadPromise = new Promise((resolve, reject) => {
    const w = window as unknown as { google?: GoogleMapsGlobal };
    if (w.google?.maps?.places) {
      resolve();
      return;
    }

    // Existing script tag from a previous load attempt? Wait for it instead of
    // adding a duplicate.
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-google-maps="1"]'
    );
    const script = existing ?? document.createElement("script");
    if (!existing) {
      // Use the synchronous loading mode so onload fires AFTER the Places
      // library is initialized (loading=async + libraries= can race).
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
        KEY
      )}&libraries=places&v=weekly`;
      script.async = true;
      script.defer = true;
      script.dataset.googleMaps = "1";
    }

    const onLoad = async () => {
      const w2 = window as unknown as { google?: GoogleMapsGlobal };
      // Prefer the documented async API; fall back to the sync namespace check.
      if (w2.google?.maps?.importLibrary) {
        try {
          await w2.google.maps.importLibrary("places");
        } catch {
          /* fall through to sync check below */
        }
      }
      const w3 = window as unknown as { google?: GoogleMapsGlobal };
      if (w3.google?.maps?.places) resolve();
      else reject(new Error("Google Maps loaded but Places library is missing"));
    };
    script.addEventListener("load", onLoad);
    script.addEventListener("error", () => reject(new Error("Failed to load Google Maps")));
    if (!existing) document.head.appendChild(script);
  });
  return loadPromise;
}
