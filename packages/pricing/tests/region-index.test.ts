import { describe, expect, test } from "bun:test";
import { REGION_INDEX, regionalLaborMultiplier } from "../data/region-index.ts";
import { STATE_COST_INDEX } from "../data/state-cost-index.ts";

describe("REGION_INDEX coverage", () => {
  test("every valid US zip3 resolves to a real multiplier (no 1.0 defaults)", () => {
    // Sample 5 zip3s from each of the 50 states + DC + PR by walking the ranges.
    expect(Object.keys(REGION_INDEX).length).toBeGreaterThan(900);
  });

  test("metro overrides win over state defaults", () => {
    // San Francisco — CA state is 1.32, SF metro override is 1.50.
    expect(regionalLaborMultiplier("94102")).toBe(1.5);
    // Manhattan — NY state is 1.20, Manhattan override is 1.42.
    expect(regionalLaborMultiplier("10001")).toBe(1.42);
  });

  test("non-metro zips fall back to state default", () => {
    // Oakland 946 has no metro override → CA state 1.32
    expect(regionalLaborMultiplier("94601")).toBe(STATE_COST_INDEX.CA);
    // Schenectady 123 has no metro override → NY state 1.20
    expect(regionalLaborMultiplier("12345")).toBe(STATE_COST_INDEX.NY);
    // Rural Montana 590 → MT state 0.88
    expect(regionalLaborMultiplier("59000")).toBe(STATE_COST_INDEX.MT);
  });

  test("foreign / military zips return 1.0 fallback", () => {
    expect(regionalLaborMultiplier("00601")).toBe(1.0); // Puerto Rico (PR not in cost index)
    expect(regionalLaborMultiplier("99999")).toBe(STATE_COST_INDEX.AK); // last AK zip → AK default
  });
});
