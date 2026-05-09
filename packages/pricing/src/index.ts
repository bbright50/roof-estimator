import type { Grade, Material, LineItem } from "@roof/shared";
import { PRICING_TABLE, PRICING_TABLE_VERSION } from "../data/pricing-table.ts";
import { REGION_INDEX } from "../data/region-index.ts";
import { permitFee } from "../data/permit-by-zip3.ts";
import { pitchMultiplier, wasteMultiplier } from "./multipliers.ts";
import { derivedQuantities } from "./derived.ts";

export { PRICING_TABLE, PRICING_TABLE_VERSION };

export interface PriceTierInput {
  totalAreaSqft: number;
  avgPitchDegrees: number;
  segmentCount: number;
  segmentAreas: number[];
  zip: string;
  material: Material;
  grade: Grade;
}

export interface PriceTierOutput {
  totalAvg: number;
  range: [number, number];
  lineItems: LineItem[];
  breakdown: {
    matBase: number;
    laborBase: number;
    pitchMultiplier: number;
    regionalLabor: number;
    wasteMultiplier: number;
    margin: number;
  };
  gradeLabel: string;
}

const MARGIN = 0.18;

export function priceTier(input: PriceTierInput): PriceTierOutput {
  const entry = PRICING_TABLE[input.material][input.grade];
  const squares = input.totalAreaSqft / 100;
  const derived = derivedQuantities({
    totalAreaSqft: input.totalAreaSqft,
    segmentCount: input.segmentCount,
    segmentAreas: input.segmentAreas,
  });
  const zip3 = input.zip.slice(0, 3);
  const regionalLabor = REGION_INDEX[zip3] ?? 1.0;
  const pMul = pitchMultiplier(input.avgPitchDegrees);
  const wMul = wasteMultiplier(input.segmentCount);

  // Regional materials multiplier: dampened version of the labor multiplier.
  // Wholesale shingle/tile costs vary regionally (~10-15%), but less aggressively
  // than labor (which can swing 30%+ between rural and coastal-metro markets).
  // Floor at 0.85 prevents materials from dropping below wholesale realism.
  const matRegionMul = Math.max(0.85, Math.pow(regionalLabor, 0.4));

  const matBase = entry.matCostPerSquare * squares;
  const laborBase = entry.laborCostPerSquare * squares;
  const matAdjusted = matBase * wMul * matRegionMul;
  const laborAdjusted = laborBase * pMul * regionalLabor;

  const dumpsterCost = squares <= 30 ? 475 : 675;
  const permit = permitFee(input.zip);
  const tearOffCost = 80 * squares;
  const underlaymentCost = 25 * squares;
  const dripEdgeCost = 2.10 * derived.dripEdgeLf;
  const iceWaterCost = 1.25 * derived.iceWaterShieldLf;
  const ridgeCapCost = 4.80 * derived.ridgeLf;
  const flashingVents = 180;

  const lineItems: LineItem[] = [
    {
      category: "materials",
      label: `${entry.label.toLowerCase()} (${input.material})`,
      qty: round1(squares),
      unit: "sq",
      unitCost: entry.matCostPerSquare,
      subtotal: round0(matAdjusted),
      source: `Pricing table ${PRICING_TABLE_VERSION} × waste ×${wMul.toFixed(2)} × region ×${matRegionMul.toFixed(2)}`,
    },
    {
      category: "materials",
      label: "Synthetic underlayment",
      qty: round1(squares),
      unit: "sq",
      unitCost: 25,
      subtotal: round0(underlaymentCost),
      source: "Pricing table flat-rate",
    },
    {
      category: "materials",
      label: "Ice & water shield (eaves + valleys)",
      qty: round0(derived.iceWaterShieldLf),
      unit: "lf",
      unitCost: 1.25,
      subtotal: round0(iceWaterCost),
      source: "Derived: eave + valley LF",
    },
    {
      category: "materials",
      label: "Drip edge (perimeter)",
      qty: round0(derived.dripEdgeLf),
      unit: "lf",
      unitCost: 2.10,
      subtotal: round0(dripEdgeCost),
      source: "Derived: perimeter LF (4·√area)",
    },
    {
      category: "materials",
      label: "Ridge cap",
      qty: round0(derived.ridgeLf),
      unit: "lf",
      unitCost: 4.80,
      subtotal: round0(ridgeCapCost),
      source: "Derived: Σ √(segmentArea)",
    },
    {
      category: "materials",
      label: "Step flashing + pipe boots + vents",
      qty: null,
      unit: "—",
      unitCost: null,
      subtotal: flashingVents,
      source: "Pricing table flat-rate",
    },
    {
      category: "labor",
      label: "Tear-off existing roof",
      qty: round1(squares),
      unit: "sq",
      unitCost: 80,
      subtotal: round0(tearOffCost),
      source: "Pricing table flat-rate",
    },
    {
      category: "labor",
      label: "Installation labor",
      qty: round1(squares),
      unit: "sq",
      unitCost: entry.laborCostPerSquare,
      subtotal: round0(laborAdjusted),
      source: `Table × pitch ×${pMul.toFixed(2)} × region ×${regionalLabor.toFixed(2)}`,
    },
    {
      category: "disposal",
      label: `Dumpster (${squares <= 30 ? "20-yard" : "30-yard"})`,
      qty: 1,
      unit: "ea",
      unitCost: dumpsterCost,
      subtotal: dumpsterCost,
      source: "Pricing table flat-rate by roof size",
    },
    {
      category: "permits",
      label: "Reroof permit",
      qty: 1,
      unit: "ea",
      unitCost: permit,
      subtotal: permit,
      source: `permit-by-zip3 lookup (zip ${input.zip.slice(0, 3)})`,
    },
  ];

  const subtotal =
    matAdjusted +
    underlaymentCost +
    iceWaterCost +
    dripEdgeCost +
    ridgeCapCost +
    flashingVents +
    tearOffCost +
    laborAdjusted +
    dumpsterCost +
    permit;
  const marginAmount = subtotal * MARGIN;
  const totalAvg = subtotal + marginAmount;

  lineItems.push({
    category: "margin",
    label: "Contractor margin",
    qty: null,
    unit: "—",
    unitCost: null,
    subtotal: round0(marginAmount),
    source: `${(MARGIN * 100).toFixed(0)}% of subtotal`,
  });

  return {
    totalAvg: round0(totalAvg),
    range: [round0(totalAvg * 0.9), round0(totalAvg * 1.1)],
    lineItems,
    breakdown: {
      matBase,
      laborBase,
      pitchMultiplier: pMul,
      regionalLabor,
      wasteMultiplier: wMul,
      margin: MARGIN,
    },
    gradeLabel: entry.label,
  };
}

function round0(n: number) {
  return Math.round(n);
}
function round1(n: number) {
  return Math.round(n * 10) / 10;
}
