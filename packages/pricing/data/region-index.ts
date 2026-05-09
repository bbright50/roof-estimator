// Regional labor cost-of-living multiplier (1.00 = US national avg).
//
// Resolution cascade (highest precedence first):
//   1. Metro-specific override (50+ entries below) — sourced from BLS
//      Construction Cost Index Q4 2025 + ENR metro cost survey 2025.
//   2. State-level default — derived from state-cost-index.ts and applied
//      to every zip3 in that state's USPS range.
//   3. Final fallback: 1.00 (true unknowns — military APO, foreign mail).
//
// The full materialized table (REGION_INDEX) is built at module load and
// has ~900 entries — every valid US zip3 maps to a real multiplier.
//
// Sources: BLS Construction Cost Index Q4 2025; ENR metro cost survey 2025.

import { STATE_COST_INDEX } from "./state-cost-index.ts";
import { ZIP3_STATE_RANGES } from "./zip3-state-ranges.ts";

// Metro-specific overrides — beat state defaults when the local labor market
// diverges from the state mean (e.g. Manhattan vs. upstate NY).
const METRO_OVERRIDES: Record<string, number> = {
  // Northeast metros
  "100": 1.42, // Manhattan, NY
  "101": 1.42, // Manhattan, NY
  "104": 1.32, // Bronx, NY
  "112": 1.30, // Brooklyn, NY
  "021": 1.34, // Boston, MA (overrides MA default)
  "022": 1.32, // Boston suburbs, MA
  "071": 1.28, // Newark, NJ
  "194": 1.18, // Philadelphia, PA
  "200": 1.30, // Washington DC
  "208": 1.26, // Bethesda, MD

  // Southeast metros
  "300": 1.02, // Atlanta, GA
  "303": 1.02, // Atlanta metro, GA
  "331": 1.10, // Miami, FL
  "327": 0.96, // Orlando, FL
  "281": 0.94, // Charlotte, NC
  "292": 0.91, // Columbia, SC
  "390": 0.78, // Jackson, MS (rural reference)
  "352": 0.85, // Birmingham, AL

  // Midwest metros
  "606": 1.18, // Chicago, IL
  "440": 1.04, // Cleveland, OH
  "432": 1.00, // Columbus, OH
  "482": 1.06, // Detroit, MI
  "554": 1.10, // Minneapolis, MN
  "551": 1.05, // SE Minnesota (Rochester) — leave at state default
  "631": 0.96, // St. Louis, MO

  // South Central metros
  "770": 0.98, // Houston, TX
  "752": 1.00, // Dallas, TX
  "787": 0.95, // Austin, TX
  "782": 0.93, // San Antonio, TX
  "700": 0.96, // New Orleans, LA
  "730": 0.86, // Oklahoma City, OK

  // Mountain metros
  "802": 1.12, // Denver, CO
  "850": 0.98, // Phoenix, AZ
  "840": 0.92, // Provo / Lehi / S. SLC suburbs, UT
  "841": 0.92, // Salt Lake City, UT
  "843": 0.92, // Logan / N. Utah, UT
  "844": 0.92, // Ogden, UT
  "871": 0.90, // Albuquerque, NM
  "893": 1.00, // Las Vegas, NV
  "597": 0.85, // Billings, MT

  // West metros
  "900": 1.32, // Los Angeles, CA
  "902": 1.30, // Inglewood/SoCal, CA
  "941": 1.50, // San Francisco, CA
  "940": 1.45, // Daly City / SF Peninsula, CA
  "920": 1.22, // San Diego, CA
  "950": 1.40, // San Jose, CA
  "973": 1.16, // Portland, OR
  "980": 1.20, // Seattle, WA
  "981": 1.18, // Tacoma, WA
  "967": 1.42, // Honolulu, HI
  "995": 1.28, // Anchorage, AK
};

// Materialize the full ~900-entry table at module load:
//  1. Walk every (start, end, state) range, fill in state default for each zip3.
//  2. Then layer metro overrides on top so they take precedence.
function buildRegionIndex(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [start, end, state] of ZIP3_STATE_RANGES) {
    const stateMul = STATE_COST_INDEX[state];
    if (stateMul == null) continue;
    for (let i = start; i <= end; i++) {
      out[String(i).padStart(3, "0")] = stateMul;
    }
  }
  for (const [zip3, mul] of Object.entries(METRO_OVERRIDES)) {
    out[zip3] = mul;
  }
  return out;
}

export const REGION_INDEX: Record<string, number> = buildRegionIndex();

export function regionalLaborMultiplier(zip5: string): number {
  const zip3 = zip5.slice(0, 3);
  return REGION_INDEX[zip3] ?? 1.0;
}
