import type { Tier } from "@roof/shared";
import { fmt } from "../lib/format.ts";
import { headlinePrice } from "../lib/display.ts";

export function CompareSwitch({
  current,
  others,
  slug,
}: {
  current: Tier;
  others: Tier[];
  slug: string;
}) {
  if (others.length === 0) return null;
  const currentTotal = headlinePrice(current).total;
  return (
    <div className="grid sm:grid-cols-2 gap-2.5">
      {others.map((o) => {
        const delta = headlinePrice(o).total - currentTotal;
        const downgrade = delta < 0;
        return (
          <div key={o.grade} className="border border-line rounded-lg p-3.5">
            <div className="text-[10.5px] uppercase tracking-wide text-muted">{o.grade}</div>
            <div className="font-bold text-sm mt-0.5">{o.gradeLabel}</div>
            <div className={`text-sm font-bold mt-1 ${downgrade ? "text-green-600" : "text-brand-warm"}`}>
              {downgrade ? `Save ${fmt.money(Math.abs(delta))}` : `Add ${fmt.money(delta)}`}
            </div>
            <div className="text-[11.5px] text-muted mt-1">
              {o.specs.lifespanYearsRange[0]}–{o.specs.lifespanYearsRange[1]} yr lifespan · {o.specs.windRatingMph} mph wind rating
            </div>
            <a
              href={`/e/${slug}/${o.grade}`}
              className="inline-block mt-2 bg-white text-brand-primary border border-brand-primary px-3 py-1.5 rounded-md text-xs font-semibold"
            >
              Switch to {o.grade}
            </a>
          </div>
        );
      })}
    </div>
  );
}
