import { describe, expect, test } from "bun:test";
import { pitchMultiplier, wasteMultiplier } from "../src/multipliers.ts";

describe("pitchMultiplier", () => {
  test("low slope (0-18°) returns 1.00", () => {
    expect(pitchMultiplier(0)).toBe(1.0);
    expect(pitchMultiplier(18)).toBe(1.0);
  });
  test("moderate (19-28°) returns 1.15", () => {
    expect(pitchMultiplier(19)).toBe(1.15);
    expect(pitchMultiplier(24)).toBe(1.15);
    expect(pitchMultiplier(28)).toBe(1.15);
  });
  test("steep (29-40°) returns 1.30", () => {
    expect(pitchMultiplier(29)).toBe(1.3);
    expect(pitchMultiplier(38)).toBe(1.3);
    expect(pitchMultiplier(40)).toBe(1.3);
  });
  test("very steep (41°+) returns 1.50", () => {
    expect(pitchMultiplier(41)).toBe(1.5);
    expect(pitchMultiplier(60)).toBe(1.5);
  });
});

describe("wasteMultiplier", () => {
  test("2 segments → 1.10 baseline", () => {
    expect(wasteMultiplier(2)).toBeCloseTo(1.1, 5);
  });
  test("1 segment → 1.10 (baseline floor)", () => {
    expect(wasteMultiplier(1)).toBeCloseTo(1.1, 5);
  });
  test("3 segments adds 2%", () => {
    expect(wasteMultiplier(3)).toBeCloseTo(1.12, 5);
  });
  test("5 segments adds 6% over baseline", () => {
    expect(wasteMultiplier(5)).toBeCloseTo(1.16, 5);
  });
});
