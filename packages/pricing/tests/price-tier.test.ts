import { describe, expect, test } from "bun:test";
import { priceTier } from "../src/index.ts";

const austinHouse = {
  totalAreaSqft: 2140,
  avgPitchDegrees: 24,
  segmentCount: 3,
  segmentAreas: [850, 820, 470],
  zip: "78704",
};

describe("priceTier — Austin 2140 sqft / 7-12 pitch / 3 segments", () => {
  test("asphalt better produces a defensible total around $14,500-$16,500", () => {
    const r = priceTier({ ...austinHouse, material: "asphalt", grade: "better" });
    expect(r.totalAvg).toBeGreaterThan(14500);
    expect(r.totalAvg).toBeLessThan(16500);
    expect(r.range[0]).toBeLessThan(r.totalAvg);
    expect(r.range[1]).toBeGreaterThan(r.totalAvg);
    expect(r.lineItems.length).toBeGreaterThanOrEqual(10);
    expect(r.lineItems.find((li) => li.label.toLowerCase().includes("shingle"))).toBeDefined();
    expect(r.lineItems.find((li) => li.label.includes("Tear-off"))).toBeDefined();
  });

  test("asphalt good is cheaper than asphalt better is cheaper than asphalt best", () => {
    const good = priceTier({ ...austinHouse, material: "asphalt", grade: "good" }).totalAvg;
    const better = priceTier({ ...austinHouse, material: "asphalt", grade: "better" }).totalAvg;
    const best = priceTier({ ...austinHouse, material: "asphalt", grade: "best" }).totalAvg;
    expect(good).toBeLessThan(better);
    expect(better).toBeLessThan(best);
  });

  test("breakdown captures all multipliers", () => {
    const r = priceTier({ ...austinHouse, material: "asphalt", grade: "better" });
    expect(r.breakdown.pitchMultiplier).toBe(1.15);
    expect(r.breakdown.regionalLabor).toBe(0.95);
    expect(r.breakdown.wasteMultiplier).toBeCloseTo(1.12, 5);
    expect(r.breakdown.margin).toBe(0.18);
  });

  test("steep pitch (45°) increases total vs moderate (24°)", () => {
    const moderate = priceTier({ ...austinHouse, material: "asphalt", grade: "better" }).totalAvg;
    const steep = priceTier({ ...austinHouse, avgPitchDegrees: 45, material: "asphalt", grade: "better" }).totalAvg;
    expect(steep).toBeGreaterThan(moderate);
  });

  test("metal best in SF (zip 941) is much more than in Mississippi (zip 390)", () => {
    const sf = priceTier({ ...austinHouse, zip: "94102", material: "metal", grade: "best" }).totalAvg;
    const ms = priceTier({ ...austinHouse, zip: "39001", material: "metal", grade: "best" }).totalAvg;
    expect(sf / ms).toBeGreaterThan(1.15);
  });
});
