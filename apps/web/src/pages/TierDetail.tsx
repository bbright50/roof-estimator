import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { Estimate, Grade } from "@roof/shared";
import { getEstimate } from "../lib/api.ts";
import { HeroBand } from "../components/HeroBand.tsx";
import { CostBreakdownTable } from "../components/CostBreakdownTable.tsx";
import { SpotComparison } from "../components/SpotComparison.tsx";
import { PitchViz } from "../components/PitchViz.tsx";
import { ScopeChecklist } from "../components/ScopeChecklist.tsx";
import { fmt } from "../lib/format.ts";

export default function TierDetail() {
  const { id, grade } = useParams<{ id: string; grade: Grade }>();
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  useEffect(() => {
    if (!id) return;
    getEstimate(id).then((e) => setEstimate(e));
  }, [id]);

  if (!estimate) return <div className="p-5 text-muted">Loading…</div>;
  const tier = estimate.tiers.find((t) => t.grade === grade);
  if (!tier) return <div className="p-5 text-red-600">Tier not found.</div>;

  return (
    <div className="max-w-3xl mx-auto p-5">
      <div className="bg-white rounded-xl border border-line overflow-hidden">
        <HeroBand estimate={estimate} backHref={`/e/${estimate.id}`} />

        <div className="px-6 py-5 border-b border-line">
          <div className="text-[11px] uppercase tracking-wider text-muted">{tier.grade.toUpperCase()}</div>
          <h2 className="text-2xl font-extrabold">{tier.gradeLabel}</h2>
          <div className="text-3xl font-extrabold mt-3 tracking-tight">{fmt.money(tier.totalAvg)}</div>
          <div className="text-xs text-muted mt-1">{fmt.range(tier.range[0], tier.range[1])} · ±10% confidence band</div>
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
            Every line traces to a specific source. Hover any row for the citation.
          </p>
          <CostBreakdownTable lineItems={tier.lineItems} total={tier.totalAvg} />
        </Section>

        <Section title="Live market comparison">
          <p className="text-xs text-muted mb-2">Two independent pricing signals, both shown for transparency.</p>
          <SpotComparison tier={tier} />
        </Section>

        <Section title="Your roof specifications">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Spec v={fmt.sqft(estimate.measurement.totalAreaSqft)} l="Total roof area" />
            <Spec v={fmt.squares(estimate.measurement.totalAreaSqft)} l="Squares" />
            <Spec v={String(estimate.measurement.segments.length)} l="Roof segments" />
            <Spec v={estimate.measurement.imageryQuality} l="Imagery quality" />
          </div>
          <PitchViz degrees={estimate.measurement.avgPitchDegrees} />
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

        <PlaceholderTail />
      </div>
    </div>
  );
}

function PlaceholderTail() {
  return <div className="px-6 py-5 text-xs text-muted">Sections 7–11 added in Task 26.</div>;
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

