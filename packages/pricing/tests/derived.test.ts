import { describe, expect, test } from "bun:test";
import { derivedQuantities } from "../src/derived.ts";

describe("derivedQuantities", () => {
  test("2140 sqft / 3 segments produces sane LF quantities", () => {
    const r = derivedQuantities({
      totalAreaSqft: 2140,
      segmentCount: 3,
      segmentAreas: [850, 820, 470],
    });
    // perimeter ≈ 4 × √2140 ≈ 185
    expect(r.perimeterLf).toBeGreaterThan(180);
    expect(r.perimeterLf).toBeLessThan(190);
    expect(r.eaveLf).toBeCloseTo(r.perimeterLf * 0.5, 1);
    // valleyLf = (3-1) * 18 = 36
    expect(r.valleyLf).toBe(36);
    // ridgeLf = √850 + √820 + √470 ≈ 29.2 + 28.6 + 21.7 ≈ 79.5
    expect(r.ridgeLf).toBeGreaterThan(75);
    expect(r.ridgeLf).toBeLessThan(85);
    expect(r.dripEdgeLf).toBe(r.perimeterLf);
    expect(r.iceWaterShieldLf).toBe(r.eaveLf + r.valleyLf);
  });

  test("single-segment roof has zero valley", () => {
    const r = derivedQuantities({ totalAreaSqft: 1500, segmentCount: 1, segmentAreas: [1500] });
    expect(r.valleyLf).toBe(0);
  });
});
