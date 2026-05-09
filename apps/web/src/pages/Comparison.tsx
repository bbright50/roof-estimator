import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { Estimate } from "@roof/shared";
import { getEstimate } from "../lib/api.ts";
import { HeroBand } from "../components/HeroBand.tsx";
import { TierCard } from "../components/TierCard.tsx";
import { SHOW_RESEARCHED_AVG } from "../lib/display.ts";

export default function Comparison() {
  const { id } = useParams<{ id: string }>();
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    getEstimate(id).then((e) => (e ? setEstimate(e) : setError("Estimate not found")));
  }, [id]);

  if (error) return <div className="p-5 text-red-600">{error}</div>;
  if (!estimate) return <div className="p-5 text-muted">Loading…</div>;

  return (
    <div className="max-w-5xl mx-auto p-5">
      <div className="bg-white rounded-xl border border-line overflow-hidden">
        <HeroBand estimate={estimate} />
        <div className="bg-white px-6 py-4 border-b border-line flex justify-between items-center text-sm">
          <div>
            Material: <strong className="capitalize">{estimate.material}</strong>
          </div>
          <span className="bg-blue-50 text-brand-primary-dark px-3 py-1 rounded-full text-[11px] font-semibold">
            Full replacement scope · tear-off included
          </span>
        </div>

        <div className="p-6 grid md:grid-cols-3 gap-4">
          {estimate.tiers.map((t) => (
            <TierCard key={t.grade} tier={t} featured={t.grade === "better"} slug={estimate.id} />
          ))}
        </div>

        <div className="bg-brand-navy text-blue-100 px-6 py-4 text-[11px] leading-relaxed">
          <strong className="text-white">How we calculated this:</strong> Roof measured by Google Solar API
          ({estimate.measurement.imageryQuality.toLowerCase()} confidence imagery).{" "}
          {SHOW_RESEARCHED_AVG ? (
            <>
              Pricing combines our researched US market table (v{estimate.pricingTableVersion}) with a live
              web-search spot price. Range reflects regional labor and pitch adjustments.
            </>
          ) : (
            <>
              Pricing from live web market search across local roofing sources, with LLM extraction of typical
              installed cost per square foot for this material grade in your area. Range is ±10% confidence band.
            </>
          )}{" "}
          LLM provider: {estimate.llmProvider}.
        </div>
      </div>
    </div>
  );
}
