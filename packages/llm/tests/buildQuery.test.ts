import { describe, expect, test } from "bun:test";
import { buildSpotPriceQuery } from "../src/buildQuery.ts";

describe("buildSpotPriceQuery", () => {
  test("falls back to grade label only when no productExamples", () => {
    const q = buildSpotPriceQuery({
      material: "asphalt",
      gradeLabel: "Architectural Shingle",
      city: "Lehi",
      state: "UT",
      year: 2026,
    });
    expect(q).not.toContain("(");
    expect(q).toContain("Architectural Shingle");
    expect(q).toContain("asphalt");
    expect(q).toContain("Lehi");
    expect(q).toContain("UT");
    expect(q).toContain("2026");
  });

  test("inserts top-2 product examples (first two words each) as OR-joined hint", () => {
    const q = buildSpotPriceQuery({
      material: "asphalt",
      gradeLabel: "Premium Designer Shingle",
      productExamples: [
        "GAF Grand Sequoia",
        "CertainTeed Grand Manor",
        "Owens Corning Berkshire Collection",
      ],
      city: "Lehi",
      state: "UT",
      year: 2026,
    });
    // First two words of each product → "GAF Grand" + "CertainTeed Grand"
    expect(q).toContain("(GAF Grand OR CertainTeed Grand)");
    // Marketing suffixes dropped
    expect(q).not.toContain("Sequoia");
    expect(q).not.toContain("Manor");
    // Third example absent (we only take 2)
    expect(q).not.toContain("Berkshire");
    expect(q).toContain("Premium Designer Shingle");
  });

  test("strips marketing suffixes that pollute search (e.g. WeatherMax → weather sites)", () => {
    const q = buildSpotPriceQuery({
      material: "asphalt",
      gradeLabel: "3-Tab Asphalt",
      productExamples: ["GAF Marquis WeatherMax", "CertainTeed XT 25"],
      city: "Lehi",
      state: "UT",
      year: 2026,
    });
    // "WeatherMax" was matching weatherapi.com — must not appear
    expect(q).not.toContain("WeatherMax");
    expect(q).toContain("GAF Marquis");
  });

  test("Good vs Better vs Best produce DIFFERENT queries (the whole point)", () => {
    const base = { material: "asphalt", city: "Lehi", state: "UT", year: 2026 };
    const good = buildSpotPriceQuery({
      ...base,
      gradeLabel: "3-Tab Asphalt",
      productExamples: ["GAF Marquis WeatherMax", "CertainTeed XT 25"],
    });
    const better = buildSpotPriceQuery({
      ...base,
      gradeLabel: "Architectural Shingle",
      productExamples: ["GAF Timberline HDZ", "CertainTeed Landmark"],
    });
    const best = buildSpotPriceQuery({
      ...base,
      gradeLabel: "Premium Designer Shingle",
      productExamples: ["GAF Grand Sequoia", "CertainTeed Grand Manor"],
    });
    expect(good).not.toBe(better);
    expect(better).not.toBe(best);
    expect(good).not.toBe(best);
  });

  test("collapses whitespace cleanly", () => {
    const q = buildSpotPriceQuery({
      material: "asphalt",
      gradeLabel: "Architectural Shingle",
      productExamples: [],
      city: "Lehi",
      state: "UT",
      year: 2026,
    });
    expect(q).not.toMatch(/\s{2,}/);
  });
});
