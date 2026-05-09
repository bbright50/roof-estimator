// USPS zip3 ranges by state. Each entry is [startZip3, endZip3, stateCode]
// (inclusive, inclusive). Source: USPS zip code prefix assignments + state
// boundary definitions. Covers the 50 states + DC + Puerto Rico.
//
// Some zip3 prefixes serve multiple states near borders (e.g. 060/061 cover
// parts of CT and Western MA); the entry below captures the state where the
// majority of the zip3's volume lives.
export const ZIP3_STATE_RANGES: ReadonlyArray<readonly [number, number, string]> = [
  // Northeast
  [5, 5, "NY"], // 00501 IRS Holtsville (special-purpose NY zip)
  [10, 27, "MA"],
  [28, 29, "RI"],
  [30, 38, "NH"],
  [39, 49, "ME"],
  [50, 59, "VT"],
  [60, 69, "CT"],
  [70, 89, "NJ"],
  [100, 149, "NY"],
  [150, 196, "PA"],
  [197, 199, "DE"],

  // South Atlantic
  [200, 205, "DC"],
  [206, 219, "MD"],
  [220, 246, "VA"],
  [247, 268, "WV"],
  [270, 289, "NC"],
  [290, 299, "SC"],
  [300, 319, "GA"],
  [320, 349, "FL"],
  [350, 369, "AL"],
  [370, 385, "TN"],
  [386, 397, "MS"],
  [398, 399, "GA"], // GA's "secondary" zip3 block

  // Midwest / Great Lakes
  [400, 427, "KY"],
  [430, 458, "OH"],
  [460, 479, "IN"],
  [480, 499, "MI"],
  [500, 528, "IA"],
  [530, 549, "WI"],
  [550, 567, "MN"],
  [570, 577, "SD"],
  [580, 588, "ND"],
  [590, 599, "MT"],
  [600, 629, "IL"],
  [630, 658, "MO"],
  [660, 679, "KS"],
  [680, 693, "NE"],

  // South Central
  [700, 714, "LA"],
  [716, 729, "AR"],
  [730, 749, "OK"],
  [750, 799, "TX"],

  // Mountain
  [800, 816, "CO"],
  [820, 831, "WY"],
  [832, 838, "ID"],
  [840, 847, "UT"],
  [850, 865, "AZ"],
  [870, 884, "NM"],
  [889, 898, "NV"],

  // Pacific
  [900, 961, "CA"],
  [967, 968, "HI"],
  [970, 979, "OR"],
  [980, 994, "WA"],
  [995, 999, "AK"],

  // Puerto Rico
  [6, 9, "PR"],
];

export function zip3ToState(zip3: string): string | null {
  const n = parseInt(zip3, 10);
  if (Number.isNaN(n)) return null;
  for (const [start, end, state] of ZIP3_STATE_RANGES) {
    if (n >= start && n <= end) return state;
  }
  return null;
}
