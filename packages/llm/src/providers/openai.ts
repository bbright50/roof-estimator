import type { LlmProvider, NarrativeInput, NarrativeResult, SpotPriceInput, SpotPriceResult } from "../index.ts";

export interface OpenAIConfig {
  model: string;
  apiKey: string;
  tavilyApiKey: string;
}

export class OpenAIProvider implements LlmProvider {
  readonly name: string;
  constructor(_cfg: OpenAIConfig) {
    this.name = "openai:stub";
  }
  async webSearchSpotPrice(_input: SpotPriceInput): Promise<SpotPriceResult> {
    throw new Error("OpenAIProvider stub — implemented in Task 19");
  }
  async writeTierNarrative(_input: NarrativeInput): Promise<NarrativeResult> {
    throw new Error("OpenAIProvider stub — implemented in Task 19");
  }
}
