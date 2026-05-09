import type { LlmProvider, NarrativeInput, NarrativeResult, SpotPriceInput, SpotPriceResult } from "../index.ts";

export interface OllamaConfig {
  model: string;
  baseUrl: string;
  tavilyApiKey: string;
}

export class OllamaProvider implements LlmProvider {
  readonly name: string;
  constructor(_cfg: OllamaConfig) {
    this.name = "ollama:stub";
  }
  async webSearchSpotPrice(_input: SpotPriceInput): Promise<SpotPriceResult> {
    throw new Error("OllamaProvider stub — implemented in Task 18");
  }
  async writeTierNarrative(_input: NarrativeInput): Promise<NarrativeResult> {
    throw new Error("OllamaProvider stub — implemented in Task 18");
  }
}
