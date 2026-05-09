import { OllamaProvider } from "./providers/ollama.ts";
import { ClaudeProvider } from "./providers/claude.ts";
import { OpenAIProvider } from "./providers/openai.ts";

export interface SpotPriceInput {
  material: string;
  gradeLabel: string;
  productExamples?: string[];
  city: string;
  state: string;
  year: number;
}
export interface SpotPriceResult {
  perSqft: number | null;
  confidence: "low" | "med" | "high";
  sourceUrls: string[];
  rawSnippets?: string[];
}
export interface NarrativeInput {
  material: string;
  region: string;
  tiers: Array<{ grade: "good" | "better" | "best"; gradeLabel: string; total: number; specs: object }>;
}
export interface NarrativeResult {
  tiers: Array<{
    grade: "good" | "better" | "best";
    headline: string;
    benefits: string[];
    tradeoffs: string[];
  }>;
}

export interface LlmProvider {
  name: string;
  webSearchSpotPrice(input: SpotPriceInput): Promise<SpotPriceResult>;
  writeTierNarrative(input: NarrativeInput): Promise<NarrativeResult>;
}

const PROVIDERS: Record<string, () => LlmProvider> = {
  ollama: () =>
    new OllamaProvider({
      model: process.env.OLLAMA_MODEL ?? "qwen2.5:14b",
      baseUrl: process.env.OLLAMA_BASE_URL ?? "http://localhost:11434/v1",
      apiKey: process.env.OLLAMA_API_KEY ?? "ollama",
      tavilyApiKey: process.env.TAVILY_API_KEY ?? "",
    }),
  claude: () =>
    new ClaudeProvider({
      model: process.env.CLAUDE_MODEL ?? "claude-opus-4-7",
      apiKey: process.env.ANTHROPIC_API_KEY ?? "",
    }),
  openai: () =>
    new OpenAIProvider({
      model: process.env.OPENAI_MODEL ?? "gpt-4o",
      apiKey: process.env.OPENAI_API_KEY ?? "",
      tavilyApiKey: process.env.TAVILY_API_KEY ?? "",
    }),
};

export function getLlm(): LlmProvider {
  const provider = process.env.LLM_PROVIDER ?? "ollama";
  const factory = PROVIDERS[provider];
  if (!factory) throw new Error(`Unknown LLM_PROVIDER: ${provider}`);
  return factory();
}
