import OpenAI from "openai";
import { tavilySearch } from "../tavily.ts";
import { parseNarrativeJson } from "../validate.ts";
import type { LlmProvider, NarrativeInput, NarrativeResult, SpotPriceInput, SpotPriceResult } from "../index.ts";

export interface OllamaConfig {
  model: string;
  baseUrl: string;
  tavilyApiKey: string;
}

export class OllamaProvider implements LlmProvider {
  readonly name: string;
  private client: OpenAI;
  private cfg: OllamaConfig;

  constructor(cfg: OllamaConfig) {
    this.cfg = cfg;
    this.name = `ollama:${cfg.model}`;
    this.client = new OpenAI({ apiKey: "ollama", baseURL: cfg.baseUrl });
  }

  async webSearchSpotPrice(input: SpotPriceInput): Promise<SpotPriceResult> {
    const query = `${input.gradeLabel} ${input.material} roof installation cost per square foot ${input.city} ${input.state} ${input.year}`;
    const results = await tavilySearch(query, this.cfg.tavilyApiKey, 5);
    if (results.length === 0) {
      return { perSqft: null, confidence: "low", sourceUrls: [], rawSnippets: [] };
    }
    const top = results.slice(0, 3);
    const snippets = top.map((r) => `URL: ${r.url}\nTITLE: ${r.title}\nSNIPPET: ${r.content}`).join("\n\n");

    const prompt = `From the search snippets below, extract a single typical INSTALLED cost per square foot (USD) for ${input.gradeLabel} ${input.material} roofing in ${input.city}, ${input.state} as of ${input.year}.

Reply with JSON ONLY (no prose, no markdown), shape:
{ "perSqft": <number|null>, "confidence": "low"|"med"|"high" }

Reject snippets that don't mention a clear $/sqft figure. Use null if you can't extract a defensible number.

SNIPPETS:
${snippets}`;

    const completion = await this.client.chat.completions.create({
      model: this.cfg.model,
      messages: [
        { role: "system", content: "You extract numeric facts from search snippets. Output JSON only." },
        { role: "user", content: prompt },
      ],
      temperature: 0,
      response_format: { type: "json_object" },
    });
    const text = completion.choices[0]?.message?.content ?? "{}";
    let parsed: { perSqft: number | null; confidence: "low" | "med" | "high" } = { perSqft: null, confidence: "low" };
    try {
      const obj = JSON.parse(text);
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
