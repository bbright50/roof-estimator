import { z } from "zod";

const EnvSchema = z.object({
  PORT: z.coerce.number().default(3001),
  DATABASE_URL: z.string().default("postgres://postgres:postgres@localhost:5432/roof"),
  GOOGLE_MAPS_KEY: z.string().default(""),
  GOOGLE_SOLAR_KEY: z.string().default(""),
  TAVILY_API_KEY: z.string().default(""),
  LLM_PROVIDER: z.enum(["ollama", "claude", "openai"]).default("ollama"),
  OLLAMA_BASE_URL: z.string().default("http://localhost:11434/v1"),
  OLLAMA_MODEL: z.string().default("qwen2.5:14b"),
  OLLAMA_API_KEY: z.string().default("ollama"),
  ANTHROPIC_API_KEY: z.string().default(""),
  CLAUDE_MODEL: z.string().default("claude-opus-4-7"),
  OPENAI_API_KEY: z.string().default(""),
  OPENAI_MODEL: z.string().default("gpt-4o"),
});

export const env = EnvSchema.parse(process.env);
