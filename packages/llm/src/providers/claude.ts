import Anthropic from "@anthropic-ai/sdk";
import { parseNarrativeJson } from "../validate.ts";
import { buildSpotPriceQuery } from "../buildQuery.ts";
import type { LlmProvider, NarrativeInput, NarrativeResult, SpotPriceInput, SpotPriceResult } from "../index.ts";

export interface ClaudeConfig {
  model: string;
  apiKey: string;
}

export class ClaudeProvider implements LlmProvider {
  readonly name: string;
  private client: Anthropic;
  private cfg: ClaudeConfig;

  constructor(cfg: ClaudeConfig) {
    this.cfg = cfg;
    this.name = `claude:${cfg.model}`;
    this.client = new Anthropic({ apiKey: cfg.apiKey });
  }

  async webSearchSpotPrice(input: SpotPriceInput): Promise<SpotPriceResult> {
    const query = buildSpotPriceQuery(input);
    const message = await this.client.messages.create({
      model: this.cfg.model,
      max_tokens: 800,
      tools: [
        {
          type: "web_search_20250305",
          name: "web_search",
          max_uses: 3,
        } as unknown as Anthropic.Tool,
      ],
      messages: [
        {
          role: "user",
          content: `Search the web for "${query}" and extract the typical installed $/sqft for this tier. Rules: ranges -> use midpoint; per-square ($/sq, 100 sqft) -> divide by 100; prefer pages mentioning this tier or its product names; null ONLY if NO $/sqft figures of any kind appear. Reply with JSON ONLY shape: { "perSqft": <number|null>, "confidence": "low"|"med"|"high", "sourceUrls": [<url>...] }.`,
        },
      ],
    });

    const textBlocks = message.content.filter((b) => b.type === "text") as Array<{ type: "text"; text: string }>;
    const text = textBlocks.map((b) => b.text).join("\n").trim();
    try {
      let cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
      const first = cleaned.indexOf("{");
      const last = cleaned.lastIndexOf("}");
      if (first >= 0 && last > first) cleaned = cleaned.slice(first, last + 1);
      const obj = JSON.parse(cleaned);
      const perSqft = typeof obj.perSqft === "number" ? obj.perSqft : null;
      const confidence: "low" | "med" | "high" = ["low", "med", "high"].includes(obj.confidence) ? obj.confidence : "low";
      const sourceUrls: string[] = Array.isArray(obj.sourceUrls) ? obj.sourceUrls : [];
      return { perSqft, confidence, sourceUrls };
    } catch {
      return { perSqft: null, confidence: "low", sourceUrls: [] };
    }
  }

  async writeTierNarrative(input: NarrativeInput): Promise<NarrativeResult> {
    const userPrompt = `Generate per-tier customer-facing narrative for a roof replacement estimate.

Material: ${input.material}
Region: ${input.region}
Tiers:
${input.tiers.map((t) => `- grade=${t.grade} label="${t.gradeLabel}" total=$${t.total}`).join("\n")}

For EACH of the three tiers, return JSON ONLY shape:
{ "tiers": [
  { "grade": "good",   "headline": "...", "benefits": ["...","...","...","..."], "tradeoffs": ["...","..."] },
  { "grade": "better", "headline": "...", "benefits": ["...","...","...","..."], "tradeoffs": ["...","..."] },
  { "grade": "best",   "headline": "...", "benefits": ["...","...","...","..."], "tradeoffs": ["...","..."] }
]}`;

    const tryOnce = async () => {
      const m = await this.client.messages.create({
        model: this.cfg.model,
        max_tokens: 1500,
        messages: [{ role: "user", content: userPrompt }],
      });
      const blocks = m.content.filter((b) => b.type === "text") as Array<{ type: "text"; text: string }>;
      return blocks.map((b) => b.text).join("\n");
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
