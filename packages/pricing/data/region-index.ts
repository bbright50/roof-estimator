// Zip3 prefix → labor cost-of-living multiplier (1.00 = US national avg)
// Sources: BLS Construction Cost Index Q4 2025; ENR metro cost survey 2025
export const REGION_INDEX: Record<string, number> = {
  // Northeast
  "100": 1.42, // Manhattan, NY
  "101": 1.42, // Manhattan, NY
  "104": 1.32, // Bronx, NY
  "112": 1.30, // Brooklyn, NY
  "021": 1.34, // Boston, MA
  "022": 1.32, // Boston suburbs
  "071": 1.28, // Newark, NJ
  "194": 1.18, // Philadelphia, PA
  "200": 1.30, // Washington DC
  "208": 1.26, // Bethesda, MD

  // Southeast
  "300": 1.02, // Atlanta, GA
  "303": 1.02, // Atlanta metro
  "331": 1.10, // Miami, FL
  "327": 0.96, // Orlando, FL
  "281": 0.94, // Charlotte, NC
  "292": 0.91, // Columbia, SC
  "390": 0.78, // Jackson, MS (rural reference)
  "352": 0.85, // Birmingham, AL

  // Midwest
  "606": 1.18, // Chicago, IL
  "440": 1.04, // Cleveland, OH
  "432": 1.00, // Columbus, OH
  "482": 1.06, // Detroit, MI
  "551": 1.10, // Minneapolis, MN
  "631": 0.96, // St. Louis, MO

  // South Central
  "770": 0.98, // Houston, TX
  "752": 1.00, // Dallas, TX
  "787": 0.95, // Austin, TX
  "782": 0.93, // San Antonio, TX
  "700": 0.96, // New Orleans, LA
  "730": 0.86, // Oklahoma City, OK

  // Mountain
  "802": 1.12, // Denver, CO
  "850": 0.98, // Phoenix, AZ
  "840": 0.92, // Provo / Lehi / S. SLC suburbs, UT
  "841": 0.92, // Salt Lake City, UT
  "843": 0.92, // Logan / N. Utah, UT
  "844": 0.92, // Ogden, UT
  "871": 0.90, // Albuquerque, NM
  "893": 1.00, // Las Vegas, NV
  "597": 0.85, // Billings, MT

  // West
  "900": 1.32, // Los Angeles, CA
  "902": 1.30, // Inglewood/SoCal
  "941": 1.50, // San Francisco, CA
  "940": 1.45, // Daly City / SF Peninsula
  "920": 1.22, // San Diego, CA
  "950": 1.40, // San Jose, CA
  "973": 1.16, // Portland, OR
  "980": 1.20, // Seattle, WA
  "981": 1.18, // Tacoma, WA
  "967": 1.42, // Honolulu, HI
  "995": 1.28, // Anchorage, AK
};

export function regionalLaborMultiplier(zip5: string): number {
  const zip3 = zip5.slice(0, 3);
  return REGION_INDEX[zip3] ?? 1.0;
}
