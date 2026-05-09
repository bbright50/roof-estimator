# Roof Estimator

End-to-end AI pipeline: address + material → 3-tier customer-facing roof estimate with auditable line-item breakdown.

## Stack
Bun monorepo · Hono (api) · Vite + React (web) · Postgres + drizzle · Google Geocoding/Solar APIs · Tavily web search · pluggable LLM (Ollama / Claude / OpenAI)

## Local dev

```bash
# 1. Postgres
docker run -d --name roof-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=roof -p 5432:5432 postgres:16

# 2. Env
cp .env.example .env  # edit GOOGLE_MAPS_KEY, GOOGLE_SOLAR_KEY, TAVILY_API_KEY, LLM_PROVIDER, ANTHROPIC_API_KEY etc.

# 3. Install + migrate + run
bun install
DATABASE_URL=postgres://postgres:postgres@localhost:5432/roof bun --filter @roof/api db:push
bun run dev:api &
bun run dev:web
```

Open http://localhost:5173.

## Switching LLM provider

Set `LLM_PROVIDER` to `ollama` (default), `claude`, or `openai`. Each provider reads its own keys from env. No code changes required.

## Deploy on Railway

See `docs/superpowers/specs/2026-05-08-roof-estimator-design.md` §4.3 and `railway.json`.

## Architecture spec

[`docs/superpowers/specs/2026-05-08-roof-estimator-design.md`](docs/superpowers/specs/2026-05-08-roof-estimator-design.md)
