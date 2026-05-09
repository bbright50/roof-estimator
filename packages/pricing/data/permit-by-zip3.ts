// Reroof permit fee by zip3 (US$). Source: each city's permit fee schedule.
// Fallback: $250 (typical mid-sized city).
export const PERMIT_BY_ZIP3: Record<string, number> = {
  "100": 450, "101": 450, "112": 400,           // NYC
  "021": 380, "022": 350,                        // Boston
  "200": 410,                                    // DC
  "606": 320,                                    // Chicago
  "770": 220, "752": 240, "787": 250,            // TX major
  "900": 420, "902": 410, "941": 540, "950": 510, "920": 380, // CA major
  "980": 360,                                    // Seattle
  "973": 340,                                    // Portland
  "300": 220, "303": 220,                        // Atlanta
  "331": 280, "327": 260,                        // FL major
};

export function permitFee(zip5: string): number {
  const zip3 = zip5.slice(0, 3);
  return PERMIT_BY_ZIP3[zip3] ?? 250;
}
