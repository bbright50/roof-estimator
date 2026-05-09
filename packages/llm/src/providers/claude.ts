import type { LlmProvider, NarrativeInput, NarrativeResult, SpotPriceInput, SpotPriceResult } from "../index.ts";

export interface ClaudeConfig {
  model: string;
  apiKey: string;
}

export class ClaudeProvider implements LlmProvider {
  readonly name: string;
  constructor(_cfg: ClaudeConfig) {
    this.name = "claude:stub";
  }
  async webSearchSpotPrice(_input: SpotPriceInput): Promise<SpotPriceResult> {
    throw new Error("ClaudeProvider stub — implemented in Task 19");
  }
  async writeTierNarrative(_input: NarrativeInput): Promise<NarrativeResult> {
    throw new Error("ClaudeProvider stub — implemented in Task 19");
  }
}
