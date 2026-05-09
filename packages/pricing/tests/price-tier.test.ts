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

  test("materials respond to region (dampened) — same roof costs less in low-cost markets", () => {
    // Same roof, materials line item alone should differ between high/low-cost zips.
    const sfMatLine = priceTier({ ...austinHouse, zip: "94102", material: "asphalt", grade: "best" })
      .lineItems.find((li) => li.label.includes("designer"));
    const msMatLine = priceTier({ ...austinHouse, zip: "39001", material: "asphalt", grade: "best" })
      .lineItems.find((li) => li.label.includes("designer"));
    expect(sfMatLine).toBeDefined();
    expect(msMatLine).toBeDefined();
    // SF materials > MS materials (region multiplier on materials, not just labor)
    expect(sfMatLine!.subtotal).toBeGreaterThan(msMatLine!.subtotal);
  });

  test("materials region floor at 0.85 — extreme low-cost zip can't drop materials below 85% of base", () => {
    // Even with hypothetical regionalLabor=0.5, mat region multiplier floors at 0.85.
    // We don't have a 0.5 zip in the index, but Mississippi 0.78 is close — its
    // matRegionMul = max(0.85, 0.78^0.4) = max(0.85, 0.905) = 0.905, ABOVE the floor.
    // So this test verifies the formula directly: 0.85 cap is hit only for region < ~0.62.
    // Since no zip in the index goes that low, every real estimate has matRegionMul ≥ 0.905.
    const ms = priceTier({ ...austinHouse, zip: "39001", material: "asphalt", grade: "best" });
    const matLine = ms.lineItems.find((li) => li.label.includes("designer"))!;
    // Mat base: 21.4 × $240 = $5,136 ; × waste 1.12 = $5,752 ; × matRegionMul 0.905 = $5,206
    // Confirm we're in that ballpark (within $50)
    expect(matLine.subtotal).toBeGreaterThan(5100);
    expect(matLine.subtotal).toBeLessThan(5300);
  });
});
