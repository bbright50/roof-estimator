import type { Estimate } from "@roof/shared";
import { fmt } from "../lib/format.ts";
import { framedSatelliteUrl } from "../lib/mapUrl.ts";

export function HeroBand({ estimate, satUrl, backHref }: { estimate: Estimate; satUrl?: string; backHref?: string }) {
  const m = estimate.measurement;
  // Frame the satellite shot tightly on the actual building. Solar API gives us
  // the exact bounding box and centroid; we use those to pick the zoom that
  // makes the building fill ~60% of the frame. Falls back to the geocoded
  // address + a fixed zoom when bbox isn't available.
  const resolvedSatUrl =
    satUrl ??
    framedSatelliteUrl(m.buildingBoundingBox, estimate.lat, estimate.lng, { fillFactor: 0.6 }) ??
    undefined;
  return (
    <div className="bg-gradient-to-br from-brand-navy to-brand-primary text-white px-6 py-6 rounded-t-xl">
      <div className="flex gap-6 items-stretch">
        {/* Left column: title at top, stats at bottom — vertically space-between */}
        <div className="flex flex-col justify-between flex-1 min-w-0 gap-4">
          <div className="flex justify-between items-start gap-3">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-blue-200">
                Roof Replacement Estimate · #{estimate.id.slice(0, 8).toUpperCase()}
              </div>
              <div className="text-base text-blue-100 mt-1">{estimate.address}</div>
            </div>
            {backHref && (
              <a
                href={backHref}
                className="text-blue-200 text-xs border border-white/25 px-3 py-1 rounded-full hover:bg-white/10 whitespace-nowrap shrink-0"
              >
                ← Back to all tiers
              </a>
            )}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
            <Stat v={fmt.sqft(m.totalAreaSqft)} l="Total roof area" />
            <Stat v={fmt.squares(m.totalAreaSqft)} l="Squares" />
            <Stat v={fmt.pitch(m.avgPitchDegrees)} l="Avg pitch" />
            <Stat v={String(m.segments.length)} l="Segments" />
            <Stat v={m.imageryQuality} l="Imagery" />
          </div>
        </div>

        {/* Right column: satellite image. Width is half; aspect-[2/1] so height
            matches what's needed; the left column stretches to match (items-stretch). */}
        <div className="w-2/5 aspect-[2/1] rounded-lg overflow-hidden bg-[repeating-linear-gradient(45deg,#2a4a3a_0_12px,#234135_12px_24px)] relative flex-shrink-0">
          {resolvedSatUrl && (
            <img
              src={resolvedSatUrl}
              alt={`Satellite view of ${estimate.address}`}
              className="w-full h-full object-contain"
              loading="lazy"
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ v, l }: { v: string; l: string }) {
  return (
    <div>
      <div className="text-lg font-bold leading-tight whitespace-nowrap">{v}</div>
      <div className="text-[11px] text-blue-200 whitespace-nowrap">{l}</div>
    </div>
  );
}
