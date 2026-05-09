import type {
  Estimate,
  EstimateInput,
  GeocodeCandidate,
  Material,
  PipelineEvent,
  RoofMeasurement,
  Tier,
} from "@roof/shared";
import { PRICING_TABLE_VERSION } from "@roof/pricing";
import { getLlm } from "@roof/llm";
import { priceAllTiers, type PartialTier } from "./steps/price.ts";

export type EmitFn = (e: PipelineEvent) => void;

export interface PipelineDeps {
  geocode: (address: string) => Promise<GeocodeCandidate[]>;
  geocodeByPlaceId: (placeId: string) => Promise<GeocodeCandidate | null>;
  buildingInsights: (
    lat: number,
    lng: number
  ) => Promise<{ measurement: RoofMeasurement; raw: unknown }>;
  extractZip: (formattedAddress: string) => string | null;
}

export type PipelineResult =
  | { status: "ambiguous"; candidates: GeocodeCandidate[] }
  | { status: "ok"; estimate: Omit<Estimate, "id" | "createdAt"> & { solarRaw: unknown } };

export async function runPipeline(
  input: EstimateInput,
  deps: PipelineDeps,
  emit: EmitFn
): Promise<PipelineResult> {
  // 1. Geocode
  emit({ step: "geocode", status: "start" });
  let candidate: GeocodeCandidate | null = null;
  if (input.placeId) {
    candidate = await deps.geocodeByPlaceId(input.placeId);
    if (!candidate) throw new Error("placeId not resolvable");
  } else {
    const candidates = await deps.geocode(input.address);
    if (candidates.length === 0) {
      emit({ step: "geocode", status: "error", detail: "no results" });
      throw new Error("Address not found");
    }
    if (candidates.length > 1 && !looksUnambiguous(candidates)) {
      emit({ step: "geocode", status: "done", detail: `${candidates.length} candidates` });
      return { status: "ambiguous", candidates };
    }
    candidate = candidates[0];
  }
  const zip = deps.extractZip(candidate.formattedAddress) ?? "00000";
  emit({ step: "geocode", status: "done", detail: candidate.formattedAddress });

  // 2. Measure
  emit({ step: "measure", status: "start" });
  const { measurement, raw } = await deps.buildingInsights(candidate.lat, candidate.lng);
  emit({
    step: "measure",
    status: "done",
    detail: `${Math.round(measurement.totalAreaSqft)} sqft, ${measurement.segments.length} segments`,
  });

  // 3. Price (deterministic)
  emit({ step: "price", status: "start" });
  const partials = priceAllTiers({ measurement, zip, material: input.material as Material });
  emit({ step: "price", status: "done", detail: `${partials.length} tiers priced` });

  // 4. Spot price (LLM web search) — parallel across tiers
  emit({ step: "spot", status: "start" });
  const llm = getLlm();
  const city = pickCity(candidate.formattedAddress);
  const state = pickState(candidate.formattedAddress);
  const spots = await Promise.all(
    partials.map((p) =>
      llm.webSearchSpotPrice({
        material: input.material,
        gradeLabel: p.gradeLabel,
        productExamples: p.specs.productExamples,
        city,
        state,
        year: new Date().getFullYear(),
      })
    )
  );
  emit({ step: "spot", status: "done", detail: `${spots.filter((s) => s.perSqft != null).length}/3 verified` });

  // 5. Narrative
  emit({ step: "narrative", status: "start" });
  const narrative = await llm.writeTierNarrative({
    material: input.material,
    region: `${city}, ${state}`,
    tiers: partials.map((p) => ({
      grade: p.grade,
      gradeLabel: p.gradeLabel,
      total: p.totalAvg,
      specs: p.specs,
    })),
  });
  emit({ step: "narrative", status: "done" });

  // 6. Compose
  const tiers: Tier[] = partials.map((p, i) => {
    const validatedSpot = validateSpotPrice(spots[i].perSqft, p, measurement.totalAreaSqft);
    return {
      grade: p.grade,
      gradeLabel: p.gradeLabel,
      totalAvg: p.totalAvg,
      range: p.range,
      lineItems: p.lineItems,
      breakdown: p.breakdown,
      spot: {
        perSqft: validatedSpot.perSqft,
        estimatedTotal: validatedSpot.estimatedTotal,
        confidence: validatedSpot.perSqft != null ? spots[i].confidence : null,
        sourceUrls: spots[i].sourceUrls,
        rejectedReason: validatedSpot.rejectedReason,
      },
      narrative: narrative.tiers.find((n) => n.grade === p.grade) ?? {
        headline: p.gradeLabel,
        benefits: ["—", "—", "—", "—"],
        tradeoffs: ["—", "—"],
      },
      specs: p.specs,
    };
  });

  return {
    status: "ok",
    estimate: {
      address: candidate.formattedAddress,
      placeId: candidate.placeId,
      lat: candidate.lat,
      lng: candidate.lng,
      material: input.material,
      measurement,
      tiers,
      pricingTableVersion: PRICING_TABLE_VERSION,
      llmProvider: llm.name,
      generatedAt: new Date().toISOString(),
      solarRaw: raw,
    },
  };
}

function looksUnambiguous(candidates: GeocodeCandidate[]): boolean {
  // If first candidate is a ROOFTOP / street_address and others are clearly different cities, treat as unambiguous
  // For hackathon simplicity: only single-result is unambiguous.
  return candidates.length === 1;
}

function pickCity(formatted: string): string {
  const parts = formatted.split(",").map((s) => s.trim());
  return parts[parts.length - 3] ?? "";
}
function pickState(formatted: string): string {
  const parts = formatted.split(",").map((s) => s.trim());
  const stateZip = parts[parts.length - 2] ?? "";
  return stateZip.split(" ")[0] ?? "";
}

function validateSpotPrice(
  spotPerSqft: number | null,
  tier: PartialTier,
  totalAreaSqft: number
): { perSqft: number | null; estimatedTotal: number | null; rejectedReason: string | null } {
  if (spotPerSqft == null) return { perSqft: null, estimatedTotal: null, rejectedReason: "no extraction" };
  const tablePerSqft = tier.totalAvg / totalAreaSqft;
  const ratio = spotPerSqft / tablePerSqft;
  if (ratio < 0.5 || ratio > 2.0) {
    return {
      perSqft: null,
      estimatedTotal: null,
      rejectedReason: `out-of-band (ratio ${ratio.toFixed(2)})`,
    };
  }
  return {
    perSqft: spotPerSqft,
    estimatedTotal: Math.round(spotPerSqft * totalAreaSqft),
    rejectedReason: null,
  };
}
