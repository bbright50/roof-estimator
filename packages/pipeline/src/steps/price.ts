import type { Material, RoofMeasurement, Tier, Grade } from "@roof/shared";
import { GRADES } from "@roof/shared";
import { priceTier, PRICING_TABLE } from "@roof/pricing";

export interface PriceStepInput {
  measurement: RoofMeasurement;
  zip: string;
  material: Material;
}

export interface PartialTier {
  grade: Grade;
  gradeLabel: string;
  totalAvg: number;
  range: [number, number];
  lineItems: Tier["lineItems"];
  breakdown: Tier["breakdown"];
  specs: Tier["specs"];
}

export function priceAllTiers(input: PriceStepInput): PartialTier[] {
  return GRADES.map((grade) => {
    const r = priceTier({
      totalAreaSqft: input.measurement.totalAreaSqft,
      avgPitchDegrees: input.measurement.avgPitchDegrees,
      segmentCount: input.measurement.segments.length,
      segmentAreas: input.measurement.segments.map((s) => s.areaSqft),
      zip: input.zip,
      material: input.material,
      grade,
    });
    const entry = PRICING_TABLE[input.material][grade];
    return {
      grade,
      gradeLabel: r.gradeLabel,
      totalAvg: r.totalAvg,
      range: r.range,
      lineItems: r.lineItems,
      breakdown: r.breakdown,
      specs: {
        productExamples: entry.productExamples,
        lifespanYearsRange: entry.lifespanYearsRange,
        warrantyYears: entry.warrantyYears,
        windRatingMph: entry.windRatingMph,
        colorOptionsCount: entry.colorOptionsCount,
      },
    };
  });
}
