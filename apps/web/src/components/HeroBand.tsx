import type { Estimate } from "@roof/shared";
import { fmt } from "../lib/format.ts";

export function HeroBand({ estimate, satUrl, backHref }: { estimate: Estimate; satUrl?: string; backHref?: string }) {
  const m = estimate.measurement;
  return (
    <div className="bg-gradient-to-br from-brand-navy to-brand-primary text-white px-6 py-6 rounded-t-xl">
      <div className="flex justify-between items-start">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-blue-200">
            Roof Replacement Estimate · #{estimate.id.slice(0, 8).toUpperCase()}
          </div>
          <div className="text-base text-blue-100 mt-1">{estimate.address}</div>
        </div>
        {backHref && (
          <a href={backHref} className="text-blue-200 text-xs border border-white/25 px-3 py-1 rounded-full hover:bg-white/10">
            ← Back to all tiers
          </a>
        )}
      </div>

      <div className="grid sm:grid-cols-2 gap-4 mt-4 items-end">
        <div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs">
            <Stat v={fmt.sqft(m.totalAreaSqft)} l="Total roof area" />
            <Stat v={fmt.squares(m.totalAreaSqft)} l="Squares" />
            <Stat v={fmt.pitch(m.avgPitchDegrees)} l="Avg pitch" />
            <Stat v={String(m.segments.length)} l="Segments" />
            <Stat v={m.imageryQuality} l="Imagery" />
          </div>
        </div>
        <div className="h-32 rounded-lg overflow-hidden bg-[repeating-linear-gradient(45deg,#2a4a3a_0_12px,#234135_12px_24px)] relative">
          {satUrl && <img src={satUrl} alt="" className="w-full h-full object-cover" />}
        </div>
      </div>
    </div>
  );
}

function Stat({ v, l }: { v: string; l: string }) {
  return (
    <div>
      <div className="text-xl font-bold leading-tight">{v}</div>
      <div className="text-[11px] text-blue-200">{l}</div>
    </div>
  );
}
