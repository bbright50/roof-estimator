import { z } from "zod";

export const MATERIALS = ["asphalt", "metal", "tile", "slate", "shake", "flat"] as const;
export const GRADES = ["good", "better", "best"] as const;
export type Material = (typeof MATERIALS)[number];
export type Grade = (typeof GRADES)[number];

export const MaterialSchema = z.enum(MATERIALS);
export const GradeSchema = z.enum(GRADES);

export const EstimateInputSchema = z.object({
  address: z.string().min(3),
  placeId: z.string().optional(),
  material: MaterialSchema,
});
export type EstimateInput = z.infer<typeof EstimateInputSchema>;

export const GeocodeCandidateSchema = z.object({
  formattedAddress: z.string(),
  placeId: z.string(),
  lat: z.number(),
  lng: z.number(),
  types: z.array(z.string()).default([]),
});
export type GeocodeCandidate = z.infer<typeof GeocodeCandidateSchema>;

export const SegmentSchema = z.object({
  areaSqft: z.number(),
  pitchDegrees: z.number(),
  azimuthDegrees: z.number(),
});
export type Segment = z.infer<typeof SegmentSchema>;

export const RoofMeasurementSchema = z.object({
  totalAreaSqft: z.number(),
  avgPitchDegrees: z.number(),
  segments: z.array(SegmentSchema),
  imageryQuality: z.enum(["HIGH", "MEDIUM", "LOW"]),
  imageryDate: z.string().optional(),
});
export type RoofMeasurement = z.infer<typeof RoofMeasurementSchema>;

export const LineItemSchema = z.object({
  category: z.enum(["materials", "labor", "disposal", "permits", "adjustments", "margin"]),
  label: z.string(),
  qty: z.number().nullable(),
  unit: z.string(),
  unitCost: z.number().nullable(),
  subtotal: z.number(),
  source: z.string(),
});
export type LineItem = z.infer<typeof LineItemSchema>;

export const TierNarrativeSchema = z.object({
  headline: z.string(),
  benefits: z.array(z.string()).length(4),
  tradeoffs: z.array(z.string()).length(2),
});
export type TierNarrative = z.infer<typeof TierNarrativeSchema>;

export const TierSpotSchema = z.object({
  perSqft: z.number().nullable(),
  estimatedTotal: z.number().nullable(),
  confidence: z.enum(["low", "med", "high"]).nullable(),
  sourceUrls: z.array(z.string()).default([]),
  rejectedReason: z.string().nullable().default(null),
});
export type TierSpot = z.infer<typeof TierSpotSchema>;

export const TierSpecsSchema = z.object({
  productExamples: z.array(z.string()),
  lifespanYearsRange: z.tuple([z.number(), z.number()]),
  warrantyYears: z.number(),
  windRatingMph: z.number(),
  colorOptionsCount: z.number(),
});
export type TierSpecs = z.infer<typeof TierSpecsSchema>;

export const TierSchema = z.object({
  grade: GradeSchema,
  gradeLabel: z.string(),
  totalAvg: z.number(),
  range: z.tuple([z.number(), z.number()]),
  lineItems: z.array(LineItemSchema),
  breakdown: z.object({
    matBase: z.number(),
    laborBase: z.number(),
    pitchMultiplier: z.number(),
    regionalLabor: z.number(),
    wasteMultiplier: z.number(),
    margin: z.number(),
  }),
  spot: TierSpotSchema,
  narrative: TierNarrativeSchema,
  specs: TierSpecsSchema,
});
export type Tier = z.infer<typeof TierSchema>;

export const EstimateSchema = z.object({
  id: z.string().uuid(),
  createdAt: z.string(),
  address: z.string(),
  placeId: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
  material: MaterialSchema,
  measurement: RoofMeasurementSchema,
  tiers: z.array(TierSchema).length(3),
  pricingTableVersion: z.string(),
  llmProvider: z.string(),
  generatedAt: z.string(),
});
export type Estimate = z.infer<typeof EstimateSchema>;

export const AmbiguousResponseSchema = z.object({
  status: z.literal("ambiguous"),
  candidates: z.array(GeocodeCandidateSchema),
});
export type AmbiguousResponse = z.infer<typeof AmbiguousResponseSchema>;

export const PipelineEventSchema = z.object({
  step: z.enum(["geocode", "measure", "price", "spot", "narrative"]),
  status: z.enum(["start", "done", "error"]),
  detail: z.string().optional(),
});
export type PipelineEvent = z.infer<typeof PipelineEventSchema>;
