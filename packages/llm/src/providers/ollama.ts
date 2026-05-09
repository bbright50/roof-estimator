import OpenAI from "openai";
import { ollamaWebSearch } from "../ollamaSearch.ts";
import { tavilySearch } from "../tavily.ts";
import { parseNarrativeJson } from "../validate.ts";
import { buildSpotPriceQuery } from "../buildQuery.ts";
import type { LlmProvider, NarrativeInput, NarrativeResult, SpotPriceInput, SpotPriceResult } from "../index.ts";

export interface OllamaConfig {
  model: string;
  baseUrl: string;
  apiKey: string;
  tavilyApiKey: string;
}

export class OllamaProvider implements LlmProvider {
  readonly name: string;
  private client: OpenAI;
  private cfg: OllamaConfig;

  constructor(cfg: OllamaConfig) {
    this.cfg = cfg;
    this.name = `ollama:${cfg.model}`;
    this.client = new OpenAI({ apiKey: cfg.apiKey || "ollama", baseURL: cfg.baseUrl });
  }

  async webSearchSpotPrice(input: SpotPriceInput): Promise<SpotPriceResult> {
    const query = buildSpotPriceQuery(input);
    // Prefer Ollama's native web_search (richer page-body content); fall back to
    // Tavily if the Ollama key isn't set or the call returns nothing.
    let results = await ollamaWebSearch(query, this.cfg.apiKey, 5);
    if (results.length === 0) {
      results = await tavilySearch(query, this.cfg.tavilyApiKey, 5);
    }
    if (results.length === 0) {
      return { perSqft: null, confidence: "low", sourceUrls: [], rawSnippets: [] };
    }
    const top = results.slice(0, 3);
    // 4000 chars/page × 3 = 12k char context — fits all current models comfortably
    // and captures the actual pricing tables which often appear deeper in the article body.
    const snippets = top
      .map((r) => `URL: ${r.url}\nTITLE: ${r.title}\nCONTENT:\n${(r.content ?? "").slice(0, 4000)}`)
      .join("\n\n---\n\n");

    const prompt = `Extract the typical INSTALLED cost per square foot (USD) for ${input.gradeLabel} ${input.material} roofing in ${input.city}, ${input.state} as of ${input.year}, from the page contents below.

Conversion rules — use whichever pricing format the page provides:
- "$4-$8 per sqft" or "$4-$8/sqft" → take midpoint → 6
- "$400-$800 per square" (per 100 sqft) → divide by 100 → midpoint
- "$X-$Y total to replace a roof" without explicit size → assume 1700 sqft typical → midpoint of (X/1700) and (Y/1700)
- "$X-$Y total to replace a 2000 sqft roof" → midpoint of (X/2000) and (Y/2000)

Tier-grade differentiation:
- For "${input.gradeLabel}", look for that exact phrase OR mentions of products in this tier (architectural, designer, premium 3-tab, etc.) and prefer that pricing.
- If the page only gives a generic "asphalt shingle" range, use it but mark confidence "low".

Sanity check: typical asphalt installed cost is $4-$12/sqft. Anything outside [2, 30] is probably wrong — return null instead.

confidence:
- "high" → 2+ pages give numbers within 25% of each other
- "med"  → one page is clearly tier-specific
- "low"  → extracting from a generic asphalt range or only one weak source

Reply with JSON ONLY (no prose, no markdown):
{ "perSqft": <number|null>, "confidence": "low"|"med"|"high" }

PAGES:
${snippets}`;

    const completion = await this.client.chat.completions.create({
      model: this.cfg.model,
      messages: [
        {
          role: "system",
          content:
            "You extract installed roofing $/sqft figures from web pages. Convert ranges/totals to a single midpoint perSqft number. Output JSON only.",
        },
        { role: "user", content: prompt },
      ],
      temperature: 0,
      max_tokens: 200,
      response_format: { type: "json_object" },
    });
    const text = completion.choices[0]?.message?.content ?? "{}";
    let parsed: { perSqft: number | null; confidence: "low" | "med" | "high" } = { perSqft: null, confidence: "low" };
    try {
      // Strip ```json ... ``` fences and slice to outermost {} — gemma sometimes wraps.
      let s = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "");
      const first = s.indexOf("{");
      const last = s.lastIndexOf("}");
      if (first >= 0 && last > first) s = s.slice(first, last + 1);
      const obj = JSON.parse(s);
      if (typeof obj.perSqft === "number") parsed.perSqft = obj.perSqft;
      if (obj.confidence === "low" || obj.confidence === "med" || obj.confidence === "high") {
        parsed.confidence = obj.confidence;
      }
    } catch {
      /* parsed remains default */
    }

    return {
      perSqft: parsed.perSqft,
      confidence: parsed.confidence,
      sourceUrls: top.map((r) => r.url),
      rawSnippets: top.map((r) => r.content),
    };
  }

  async writeTierNarrative(input: NarrativeInput): Promise<NarrativeResult> {
    const userPrompt = `Generate per-tier customer-facing narrative for a roof replacement estimate.

Material: ${input.material}
Region: ${input.region}

Tiers:
${input.tiers
  .map((t) => `- grade=${t.grade} label="${t.gradeLabel}" total=$${t.total} specs=${JSON.stringify(t.specs)}`)
  .join("\n")}

For EACH of the three tiers, write:
- "headline": a 6-10 word punchy line
- "benefits": EXACTLY 4 short benefit bullets (≤12 words each)
- "tradeoffs": EXACTLY 2 honest tradeoff bullets

Reply with JSON ONLY, shape:
{
  "tiers": [
    { "grade": "good",   "headline": "...", "benefits": ["...","...","...","..."], "tradeoffs": ["...","..."] },
    { "grade": "better", "headline": "...", "benefits": ["...","...","...","..."], "tradeoffs": ["...","..."] },
    { "grade": "best",   "headline": "...", "benefits": ["...","...","...","..."], "tradeoffs": ["...","..."] }
  ]
}`;

    const tryOnce = async () => {
      const completion = await this.client.chat.completions.create({
        model: this.cfg.model,
        messages: [
          { role: "system", content: "You are a precise contractor copywriter. Output JSON only." },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.3,
        response_format: { type: "json_object" },
      });
      return completion.choices[0]?.message?.content ?? "{}";
    };

    let raw = await tryOnce();
    try {
      return parseNarrativeJson(raw);
    } catch {
      raw = await tryOnce();
      return parseNarrativeJson(raw);
    }
  }
}
