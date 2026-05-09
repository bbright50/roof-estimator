import type { SpotPriceInput } from "./index.ts";

/**
 * Trims a product name to its first two words (manufacturer + product line)
 * so search hints don't carry marketing suffixes that pollute Tavily results.
 *   "GAF Marquis WeatherMax" -> "GAF Marquis"   (was matching weatherapi.com)
 *   "CertainTeed XT 25"      -> "CertainTeed XT"
 *   "GAF Timberline HDZ"     -> "GAF Timberline"
 *   "GAF Grand Sequoia"      -> "GAF Grand"
 */
function searchableProductName(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .join(" ")
    .trim();
}

/**
 * Builds a Tavily search query for spot-price lookup.
 * The top two product examples (cleaned) bias results toward grade-specific
 * pricing pages, so adjacent tiers don't end up extracting the same number
 * from the same generic snippet.
 */
export function buildSpotPriceQuery(input: SpotPriceInput): string {
  const products = input.productExamples ?? [];
  const cleaned = products.slice(0, 2).map(searchableProductName).filter(Boolean);
  const productHint = cleaned.length > 0 ? `(${cleaned.join(" OR ")})` : "";
  return `${input.gradeLabel} ${productHint} ${input.material} roof installation cost per square foot ${input.city} ${input.state} ${input.year}`
    .replace(/\s+/g, " ")
    .trim();
}
