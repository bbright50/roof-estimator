import { describe, expect, test } from "bun:test";
import { parseNarrativeJson, NarrativeJsonSchema } from "../src/validate.ts";

describe("parseNarrativeJson", () => {
  test("valid JSON parses cleanly", () => {
    const valid = {
      tiers: [
        { grade: "good", headline: "h", benefits: ["a", "b", "c", "d"], tradeoffs: ["x", "y"] },
        { grade: "better", headline: "h", benefits: ["a", "b", "c", "d"], tradeoffs: ["x", "y"] },
        { grade: "best", headline: "h", benefits: ["a", "b", "c", "d"], tradeoffs: ["x", "y"] },
      ],
    };
    const parsed = parseNarrativeJson(JSON.stringify(valid));
    expect(parsed.tiers).toHaveLength(3);
  });

  test("strips markdown code fences", () => {
    const wrapped = "```json\n" + JSON.stringify({
      tiers: [
        { grade: "good", headline: "h", benefits: ["a", "b", "c", "d"], tradeoffs: ["x", "y"] },
        { grade: "better", headline: "h", benefits: ["a", "b", "c", "d"], tradeoffs: ["x", "y"] },
        { grade: "best", headline: "h", benefits: ["a", "b", "c", "d"], tradeoffs: ["x", "y"] },
      ],
    }) + "\n```";
    expect(() => parseNarrativeJson(wrapped)).not.toThrow();
  });

  test("rejects malformed JSON with a clear error", () => {
    expect(() => parseNarrativeJson("not json at all")).toThrow();
  });
});
