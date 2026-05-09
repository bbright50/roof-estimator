import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { Estimate, Grade } from "@roof/shared";
import { getEstimate } from "../lib/api.ts";
import { HeroBand } from "../components/HeroBand.tsx";
import { CostBreakdownTable } from "../components/CostBreakdownTable.tsx";
import { SpotComparison } from "../components/SpotComparison.tsx";
import { PitchViz } from "../components/PitchViz.tsx";
import { ScopeChecklist } from "../components/ScopeChecklist.tsx";
import { Timeline } from "../components/Timeline.tsx";
import { CompareSwitch } from "../components/CompareSwitch.tsx";
import { fmt } from "../lib/format.ts";
import { SHOW_RESEARCHED_AVG, displayLineItems, headlinePrice } from "../lib/display.ts";

export default function TierDetail() {
  const { id, grade } = useParams<{ id: string; grade: Grade }>();
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    getEstimate(id).then((e) => (e ? setEstimate(e) : setError("Estimate not found")));
  }, [id]);

  if (error) return <div className="p-5 text-red-600">{error}</div>;
  if (!estimate) return <div className="p-5 text-muted">Loading…</div>;
  const tier = estimate.tiers.find((t) => t.grade === grade);
  if (!tier) return <div className="p-5 text-red-600">Tier not found.</div>;
  const head = headlinePrice(tier);
  const breakdown = displayLineItems(tier);

  return (
    <div className="max-w-3xl mx-auto p-5">
      <div className="bg-white rounded-xl border border-line overflow-hidden">
        <HeroBand estimate={estimate} backHref={`/e/${estimate.id}`} />

        <div className="px-6 py-5 border-b border-line">
          <div className="text-[11px] uppercase tracking-wider text-muted">{tier.grade.toUpperCase()}</div>
          <h2 className="text-2xl font-extrabold">{tier.gradeLabel}</h2>
          <div className="text-3xl font-extrabold mt-3 tracking-tight">{fmt.money(head.total)}</div>
          <div className="text-xs text-muted mt-1">
            {fmt.range(head.range[0], head.range[1])} · ±{Math.round(head.bandPct * 100)}% probable range
          </div>
        </div>

        <Section title="What you're getting">
          <h3 className="font-bold text-base">{tier.gradeLabel}</h3>
          <p className="text-sm text-muted mt-1">{tier.narrative.headline}</p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {tier.specs.productExamples.map((p) => (
              <span key={p} className="bg-blue-50 text-brand-primary-dark px-2.5 py-1 rounded-full text-[11px] font-semibold">
                {p}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
            <Spec v={`${tier.specs.lifespanYearsRange[0]}–${tier.specs.lifespanYearsRange[1]} yr`} l="Lifespan" />
            <Spec v={`${tier.specs.windRatingMph} mph`} l="Wind rating" />
            <Spec v={`${tier.specs.warrantyYears} yr`} l="Mfr warranty" />
            <Spec v={`${tier.specs.colorOptionsCount}+`} l="Style options" />
          </div>
        </Section>

        <Section title="Detailed cost breakdown">
          <p className="text-xs text-muted mb-2">
            {breakdown.rebased
              ? "Each line's share of the total comes from our researched cost structure, applied to the live market price above. Hover any row for the source citation."
              : "Every line traces to a specific source. Hover any row for the citation."}
          </p>
          <CostBreakdownTable lineItems={breakdown.items} total={breakdown.total} />
        </Section>

        {SHOW_RESEARCHED_AVG ? (
          <Section title="Live market comparison">
            <p className="text-xs text-muted mb-2">Two independent pricing signals, both shown for transparency.</p>
            <SpotComparison tier={tier} />
          </Section>
        ) : (
          tier.spot.sourceUrls.length > 0 && (
            <Section title="Pricing sources">
              <p className="text-xs text-muted mb-2">
                Live market data extracted from the following Utah-area roofing sources:
              </p>
              <ul className="text-[12.5px] space-y-1">
                {tier.spot.sourceUrls.slice(0, 3).map((u) => (
                  <li key={u} className="truncate">
                    <a href={u} target="_blank" rel="noreferrer" className="text-brand-primary hover:underline">
                      {u.replace(/^https?:\/\//, "")}
                    </a>
                  </li>
                ))}
              </ul>
            </Section>
          )
        )}

        <Section title="Your roof specifications">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Spec v={fmt.sqft(estimate.measurement.totalAreaSqft)} l="Total roof area" />
            <Spec v={fmt.squares(estimate.measurement.totalAreaSqft)} l="Squares" />
            <Spec v={String(estimate.measurement.segments.length)} l="Roof segments" />
            <Spec v={estimate.measurement.imageryQuality} l="Imagery quality" />
          </div>
          <PitchViz degrees={estimate.measurement.avgPitchDegrees} />
          {estimate.measurement.edgeBreakdown && (
            <div className="mt-4">
              <div className="text-[11px] uppercase tracking-wider text-muted font-bold mb-2">
                Roof line items
              </div>
              <table className="w-full text-xs">
                <tbody>
                  {[
                    { label: "Eaves", lf: estimate.measurement.edgeBreakdown.eaveLf },
                    { label: "Rakes", lf: estimate.measurement.edgeBreakdown.rakeLf },
                    { label: "Ridge & hip", lf: estimate.measurement.edgeBreakdown.ridgeHipLf },
                    { label: "Valleys", lf: estimate.measurement.edgeBreakdown.valleyLf },
                  ].map((row) => (
                    <tr key={row.label} className="border-b border-line">
                      <td className="py-1.5">{row.label}</td>
                      <td className="py-1.5 text-right tabular-nums">{Math.round(row.lf).toLocaleString()} LF</td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td className="py-2">Total roof line</td>
                    <td className="py-2 text-right tabular-nums">{Math.round(estimate.measurement.edgeBreakdown.totalLf).toLocaleString()} LF</td>
                  </tr>
                </tbody>
              </table>
              <p className="text-[11px] text-muted mt-2">
                Eaves and rakes measured directly from the Solar API DSM raster; ridge/hip and valleys derived from total interior length using a reference-calibrated 85/15 split. Approximate; commercial measurement products (EagleView, Hover) report ±5% with stereo imagery and human review.
              </p>
            </div>
          )}
          <table className="w-full text-xs mt-3">
            <thead>
              <tr>
                <th className="text-left text-muted text-[10px] uppercase tracking-wide py-1.5">Segment</th>
                <th className="text-left text-muted text-[10px] uppercase tracking-wide py-1.5">Area</th>
                <th className="text-left text-muted text-[10px] uppercase tracking-wide py-1.5">Pitch</th>
                <th className="text-left text-muted text-[10px] uppercase tracking-wide py-1.5">Azimuth</th>
              </tr>
            </thead>
            <tbody>
              {estimate.measurement.segments.map((s, i) => (
                <tr key={i} className="border-b border-line">
                  <td className="py-1.5">Segment {i + 1}</td>
                  <td className="py-1.5">{fmt.sqft(s.areaSqft)}</td>
                  <td className="py-1.5">{fmt.pitch(s.pitchDegrees)} ({s.pitchDegrees.toFixed(0)}°)</td>
                  <td className="py-1.5">{s.azimuthDegrees.toFixed(0)}°</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section title="What's included">
          <ScopeChecklist />
        </Section>

        <Section title="Timeline & process">
          <Timeline squares={estimate.measurement.totalAreaSqft / 100} />
        </Section>

        <Section title="Warranty coverage">
          <div className="grid sm:grid-cols-2 gap-3">
            <Spec v={`${tier.specs.warrantyYears}-year mfr`} l="Material warranty (prorated after year 10)" />
            <Spec v="10-year" l="Workmanship warranty (industry standard)" />
          </div>
        </Section>

        <Section title="Considering a different tier?">
          <CompareSwitch
            current={tier}
            others={estimate.tiers.filter((t) => t.grade !== tier.grade)}
            slug={estimate.id}
          />
        </Section>

        <Section title="Next steps">
          <div className="flex flex-wrap gap-2.5">
            <button className="bg-brand-primary text-white px-4 py-2.5 rounded-md font-semibold text-sm">
              Schedule a consultation
            </button>
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(window.location.href)}
              className="bg-white text-brand-primary border border-brand-primary px-4 py-2.5 rounded-md font-semibold text-sm"
            >
              Copy share link
            </button>
            <a
              href={`mailto:?subject=Roof%20estimate&body=${encodeURIComponent(window.location.href)}`}
              className="bg-white text-brand-primary border border-brand-primary px-4 py-2.5 rounded-md font-semibold text-sm"
            >
              Email this estimate
            </a>
          </div>
        </Section>

        <div className="bg-brand-navy text-blue-100 px-6 py-5 text-[11px] leading-relaxed grid sm:grid-cols-2 gap-4">
          <div>
            <strong className="text-white">How this estimate was generated</strong>
            <br />
            Roof measured by Google Solar API · imagery {estimate.measurement.imageryQuality.toLowerCase()} confidence
            <br />
            {head.source === "spot" ? (
              <>
                Pricing: live web market search + LLM extraction from current Utah-area roofing sources, validated within ±2× of internal reference table
                <br />
                Pitch & waste characteristics from Solar API segment data
              </>
            ) : (
              <>
                Pricing: researched US market table v{estimate.pricingTableVersion}
                <br />
                Live spot price: web search + LLM extraction · validated within 0.5×–2.0× of static table
                <br />
                Pitch & waste adjustments derived from Solar API segment data
              </>
            )}
          </div>
          <div>
            <strong className="text-white">Estimate metadata</strong>
            <br />
            ID: {estimate.id.slice(0, 8).toUpperCase()}
            <br />
            Slug: /e/{estimate.id}/{tier.grade}
            <br />
            Generated: {new Date(estimate.generatedAt).toLocaleString()}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-6 py-5 border-b border-line">
      <div className="text-[11px] uppercase tracking-wider text-muted font-bold mb-2">{title}</div>
      {children}
    </div>
  );
}

function Spec({ v, l }: { v: string; l: string }) {
  return (
    <div className="bg-bg rounded-lg p-3">
      <div className="text-base font-bold">{v}</div>
      <div className="text-[11px] text-muted mt-0.5">{l}</div>
    </div>
  );
}

