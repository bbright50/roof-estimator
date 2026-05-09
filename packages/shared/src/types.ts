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
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  types: z.array(z.string()).default([]),
});
export type GeocodeCandidate = z.infer<typeof GeocodeCandidateSchema>;

export const SegmentSchema = z.object({
  areaSqft: z.number().nonnegative(),
  pitchDegrees: z.number().min(0).max(90),
  azimuthDegrees: z.number().min(0).max(360),
});
export type Segment = z.infer<typeof SegmentSchema>;

export const LatLngSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type LatLng = z.infer<typeof LatLngSchema>;

export const BoundingBoxSchema = z.object({
  ne: LatLngSchema,
  sw: LatLngSchema,
});
export type BoundingBox = z.infer<typeof BoundingBoxSchema>;

/**
 * Linear-foot breakdown of the roof's edge skeleton, derived from the Solar
 * API DSM raster.
 *
 *   totalLf    = sum of all classified roof edges (interior + boundary)
 *   perimeterLf = mask boundary, equals eaveLf + rakeLf
 *   eaveLf, rakeLf — DSM-classified outer-edge categories
 *   ridgeHipLf, valleyLf — interior LF (totalLf − perimeterLf), split 85/15
 *     using the empirical reference proportion. Per-pixel ridge/hip/valley
 *     classification is too noisy to ship, but the interior total is solid
 *     and the 85/15 split is consistent across the reference set.
 */
export const EdgeBreakdownSchema = z.object({
  totalLf: z.number(),
  perimeterLf: z.number(),
  eaveLf: z.number(),
  rakeLf: z.number(),
  ridgeHipLf: z.number(),
  valleyLf: z.number(),
});
export type EdgeBreakdown = z.infer<typeof EdgeBreakdownSchema>;

export const RoofMeasurementSchema = z.object({
  totalAreaSqft: z.number(),
  avgPitchDegrees: z.number(),
  segments: z.array(SegmentSchema),
  // matches Google Solar API ImageryQuality enum (uppercase)
  imageryQuality: z.enum(["HIGH", "MEDIUM", "LOW"]),
  imageryDate: z.string().datetime().optional(),
  // Solar API building geometry — used by the FE to frame the satellite image
  // tightly on the actual building rather than the geocoded street address
  // (which often falls between houses).
  buildingCenter: LatLngSchema.optional(),
  buildingBoundingBox: BoundingBoxSchema.optional(),
  /** DSM-derived linear-foot breakdown. Optional — null if dataLayers fetch
   *  failed for this property (low-quality coverage, etc.). */
  edgeBreakdown: EdgeBreakdownSchema.nullable().optional(),
});
export type RoofMeasurement = z.infer<typeof RoofMeasurementSchema>;

export const LineItemSchema = z.object({
  category: z.enum(["materials", "labor", "disposal", "permits", "adjustments", "margin"]),
  label: z.string(),
  qty: z.number().nullable(),
  unit: z.enum(["sq", "lf", "ea", "—"]),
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
  sourceUrls: z.array(z.string().url()).default([]),
  rejectedReason: z.string().nullable().default(null),
});
export type TierSpot = z.infer<typeof TierSpotSchema>;

export const TierSpecsSchema = z.object({
  productExamples: z.array(z.string()),
  lifespanYearsRange: z
    .tuple([z.number(), z.number()])
    .refine(([a, b]) => a <= b, "lifespan range must be ascending"),
  warrantyYears: z.number(),
  windRatingMph: z.number(),
  colorOptionsCount: z.number(),
});
export type TierSpecs = z.infer<typeof TierSpecsSchema>;

export const TierSchema = z.object({
  grade: GradeSchema,
  gradeLabel: z.string(),
  totalAvg: z.number(),
  range: z
    .tuple([z.number(), z.number()])
    .refine(([a, b]) => a <= b, "range must be ascending"),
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
  createdAt: z.string().datetime(),
  address: z.string(),
  placeId: z.string().nullable(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  material: MaterialSchema,
  measurement: RoofMeasurementSchema,
  tiers: z.array(TierSchema).length(3),
  pricingTableVersion: z.string(),
  llmProvider: z.string(),
  generatedAt: z.string().datetime(),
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
