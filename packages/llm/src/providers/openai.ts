import OpenAI from "openai";
import { tavilySearch } from "../tavily.ts";
import { parseNarrativeJson } from "../validate.ts";
import { buildSpotPriceQuery } from "../buildQuery.ts";
import type { LlmProvider, NarrativeInput, NarrativeResult, SpotPriceInput, SpotPriceResult } from "../index.ts";

export interface OpenAIConfig {
  model: string;
  apiKey: string;
  tavilyApiKey: string;
}

export class OpenAIProvider implements LlmProvider {
  readonly name: string;
  private client: OpenAI;
  private cfg: OpenAIConfig;

  constructor(cfg: OpenAIConfig) {
    this.cfg = cfg;
    this.name = `openai:${cfg.model}`;
    this.client = new OpenAI({ apiKey: cfg.apiKey });
  }

  async webSearchSpotPrice(input: SpotPriceInput): Promise<SpotPriceResult> {
    const query = buildSpotPriceQuery(input);
    const results = await tavilySearch(query, this.cfg.tavilyApiKey, 5);
    if (results.length === 0) return { perSqft: null, confidence: "low", sourceUrls: [] };
    const top = results.slice(0, 3);
    const snippets = top.map((r) => `URL: ${r.url}\nTITLE: ${r.title}\nSNIPPET: ${r.content}`).join("\n\n");

    const prompt = `From these search snippets, extract the typical installed $/sqft for ${input.gradeLabel} ${input.material} in ${input.city}, ${input.state} ${input.year}.
Rules: ranges -> use midpoint; per-square ($/sq, 100 sqft) -> divide by 100; prefer snippets matching this tier; null ONLY if zero $/sqft figures of any kind appear.
Output JSON: { "perSqft": <number|null>, "confidence": "low"|"med"|"high" }
SNIPPETS:
${snippets}`;
    const c = await this.client.chat.completions.create({
      model: this.cfg.model,
      messages: [
        { role: "system", content: "Output JSON only." },
        { role: "user", content: prompt },
      ],
      temperature: 0,
      response_format: { type: "json_object" },
    });
    const text = c.choices[0]?.message?.content ?? "{}";
    try {
      let s = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "");
      const first = s.indexOf("{");
      const last = s.lastIndexOf("}");
      if (first >= 0 && last > first) s = s.slice(first, last + 1);
      const obj = JSON.parse(s);
      const perSqft = typeof obj.perSqft === "number" ? obj.perSqft : null;
      const confidence = (["low", "med", "high"] as const).includes(obj.confidence) ? obj.confidence : "low";
      return { perSqft, confidence, sourceUrls: top.map((r) => r.url) };
    } catch {
      return { perSqft: null, confidence: "low", sourceUrls: top.map((r) => r.url) };
    }
  }

  async writeTierNarrative(input: NarrativeInput): Promise<NarrativeResult> {
    const userPrompt = `Generate per-tier customer-facing narrative.

Material: ${input.material}
Region: ${input.region}
Tiers:
${input.tiers.map((t) => `- grade=${t.grade} label="${t.gradeLabel}" total=$${t.total}`).join("\n")}

For each of the three tiers, output JSON ONLY:
{ "tiers": [
  { "grade":"good","headline":"...","benefits":["...","...","...","..."],"tradeoffs":["...","..."] },
  { "grade":"better","headline":"...","benefits":["...","...","...","..."],"tradeoffs":["...","..."] },
  { "grade":"best","headline":"...","benefits":["...","...","...","..."],"tradeoffs":["...","..."] }
]}`;

    const tryOnce = async () => {
      const c = await this.client.chat.completions.create({
        model: this.cfg.model,
        messages: [
          { role: "system", content: "Output JSON only." },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.3,
        response_format: { type: "json_object" },
      });
      return c.choices[0]?.message?.content ?? "{}";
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
