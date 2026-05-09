// State-level construction labor cost multiplier (1.00 = US national avg).
// Sources: BLS Construction Cost Index 2025 + ENR Q4 2025 metro construction
// cost survey, averaged for residential construction. State-level granularity;
// metro-specific overrides in region-index.ts take precedence where present.
export const STATE_COST_INDEX: Record<string, number> = {
  AL: 0.85, // Alabama
  AK: 1.30, // Alaska — high freight + labor scarcity
  AZ: 0.94, // Arizona
  AR: 0.81, // Arkansas
  CA: 1.32, // California — varies wildly; metro overrides for SF/LA/SJ/SD
  CO: 1.05, // Colorado — Denver metro overrides
  CT: 1.20, // Connecticut
  DC: 1.30, // District of Columbia
  DE: 1.00, // Delaware
  FL: 0.96, // Florida — Miami override
  GA: 0.96, // Georgia — Atlanta overrides
  HI: 1.40, // Hawaii — high freight
  ID: 0.88, // Idaho
  IL: 1.10, // Illinois — Chicago override
  IN: 0.94, // Indiana
  IA: 0.92, // Iowa
  KS: 0.90, // Kansas
  KY: 0.88, // Kentucky
  LA: 0.94, // Louisiana — New Orleans override
  ME: 0.99, // Maine
  MD: 1.10, // Maryland — Bethesda override
  MA: 1.25, // Massachusetts — Boston overrides
  MI: 1.00, // Michigan — Detroit override
  MN: 1.05, // Minnesota — Minneapolis override
  MS: 0.80, // Mississippi
  MO: 0.94, // Missouri — St. Louis override
  MT: 0.88, // Montana — Billings override
  NE: 0.92, // Nebraska
  NV: 1.00, // Nevada — Las Vegas override
  NH: 1.05, // New Hampshire
  NJ: 1.18, // New Jersey — Newark override
  NM: 0.88, // New Mexico — Albuquerque override
  NY: 1.20, // New York — NYC overrides handle Manhattan/BX/BK
  NC: 0.92, // North Carolina — Charlotte override
  ND: 0.92, // North Dakota
  OH: 0.97, // Ohio — Cleveland/Columbus overrides
  OK: 0.86, // Oklahoma — OKC override
  OR: 1.10, // Oregon — Portland override
  PA: 1.05, // Pennsylvania — Philadelphia override
  RI: 1.10, // Rhode Island
  SC: 0.90, // South Carolina — Columbia override
  SD: 0.88, // South Dakota
  TN: 0.90, // Tennessee
  TX: 0.95, // Texas — major metros override
  UT: 0.92, // Utah — SLC/Lehi overrides aligned to this
  VT: 1.00, // Vermont
  VA: 1.00, // Virginia
  WA: 1.15, // Washington — Seattle/Tacoma overrides
  WV: 0.86, // West Virginia
  WI: 1.00, // Wisconsin
  WY: 0.90, // Wyoming
};
