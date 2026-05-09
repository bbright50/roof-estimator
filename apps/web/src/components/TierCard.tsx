import type { Tier } from "@roof/shared";
import { fmt } from "../lib/format.ts";
import { SHOW_RESEARCHED_AVG, headlinePrice } from "../lib/display.ts";

export function TierCard({ tier, featured, slug }: { tier: Tier; featured: boolean; slug: string }) {
  const head = headlinePrice(tier);
  return (
    <div
      className={`relative bg-white border rounded-xl p-5 ${
        featured ? "border-brand-primary border-2 -translate-y-1 shadow-[0_8px_24px_rgba(26,115,232,0.18)]" : "border-line"
      }`}
    >
      {featured && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-brand-warm text-white text-[10px] uppercase tracking-wider font-bold px-3 py-1 rounded-full">
          Most Popular
        </span>
      )}
      <div className="text-[11px] uppercase tracking-wider text-muted">
        {capitalize(tier.grade)}
      </div>
      <div className="font-bold text-base">{tier.gradeLabel}</div>

      <div className="my-3">
        <div className="text-2xl font-extrabold">{fmt.money(head.total)}</div>
        <div className="text-[11px] text-muted mt-0.5">
          {fmt.range(head.range[0], head.range[1])} · ±{Math.round(head.bandPct * 100)}%
          {head.confidence ? ` ${head.confidence} conf.` : ""}
        </div>
        {SHOW_RESEARCHED_AVG && tier.spot.estimatedTotal != null && (
          <div className="grid grid-cols-2 text-[11px] mt-2 pt-2 border-t border-dashed border-line">
            <span className="text-muted">Researched avg</span>
            <span className="text-right font-semibold">{fmt.money(tier.totalAvg)}</span>
            <span className="text-muted">Live spot price</span>
            <span className="text-right font-semibold">{fmt.money(tier.spot.estimatedTotal)}</span>
          </div>
        )}
      </div>

      <ul className="text-[12px] space-y-1 my-3">
        {tier.narrative.benefits.slice(0, 4).map((b, i) => (
          <li key={i} className="pl-5 relative">
            <span className="absolute left-0 text-brand-primary font-bold">✓</span>
            {b}
          </li>
        ))}
      </ul>

      <a
        href={`/e/${slug}/${tier.grade}`}
        className={`block text-center w-full py-2.5 rounded-md font-semibold text-sm ${
          featured ? "bg-brand-primary text-white" : "border border-brand-primary text-brand-primary bg-white"
        }`}
      >
        Choose {capitalize(tier.grade)}
      </a>
    </div>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
