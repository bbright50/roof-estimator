import type { Tier } from "@roof/shared";
import { fmt } from "../lib/format.ts";

export function SpotComparison({ tier }: { tier: Tier }) {
  return (
    <div className="grid sm:grid-cols-2 gap-3.5">
      <Box label="Researched average" num={fmt.money(tier.totalAvg)} note="From our hand-curated US market table. Sources: HomeAdvisor, RoofingCalc, Modernize, Angi." />
      <Box
        label="Live spot price"
        live
        num={tier.spot.estimatedTotal != null ? fmt.money(tier.spot.estimatedTotal) : "Unavailable"}
        note={
          tier.spot.estimatedTotal != null
            ? `Confidence: ${tier.spot.confidence}. Sources:`
            : `Reason: ${tier.spot.rejectedReason ?? "no extraction"}`
        }
        urls={tier.spot.sourceUrls}
      />
    </div>
  );
}

function Box({
  label,
  num,
  note,
  urls,
  live,
}: {
  label: string;
  num: string;
  note: string;
  urls?: string[];
  live?: boolean;
}) {
  return (
    <div
      className={`rounded-lg p-3.5 border ${
        live ? "border-amber-300 bg-amber-50" : "border-line bg-bg"
      }`}
    >
      <div className="text-[10.5px] uppercase tracking-wide text-muted">{label}</div>
      <div className="text-2xl font-extrabold mt-0.5">{num}</div>
      <div className="text-[11px] text-muted mt-1.5">{note}</div>
      {urls && urls.length > 0 && (
        <ul className="mt-1 space-y-0.5">
          {urls.map((u) => (
            <li key={u} className="text-[11px] truncate">
              <a href={u} target="_blank" rel="noreferrer" className="text-brand-primary hover:underline">
                {u.replace(/^https?:\/\//, "")}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
