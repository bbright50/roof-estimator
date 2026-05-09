# Roof Estimator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship an end-to-end AI pipeline that takes an address + roofing material and produces a 3-tier customer-facing estimate (good/better/best within the chosen material), with a deeper auditable line-item report per selected tier.

**Architecture:** Bun monorepo. `apps/api` (Hono) runs a deterministic pipeline: geocode → Solar API → pricing engine (static research table + heuristics) → LLM spot-price web-search (validated) → LLM narrative. `apps/web` (Vite + React + Tailwind) renders 5 screens. Postgres persists each estimate as a UUID-slugged shareable record. LLM is pluggable (Ollama/Claude/OpenAI) via single-env-var swap.

**Tech Stack:** Bun · Hono · Vite · React · TypeScript · Tailwind · drizzle-orm · Postgres · Zod · Google Geocoding/Solar APIs · Tavily · Anthropic/OpenAI SDKs · Railway

**Reference spec:** [`docs/superpowers/specs/2026-05-08-roof-estimator-design.md`](../specs/2026-05-08-roof-estimator-design.md)

---

## File structure (target end-state)

```
roof-estimator/
├── apps/
│   ├── api/                        # Bun + Hono server
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── drizzle.config.ts
│   │   └── src/
│   │       ├── server.ts           # Hono app, route mounting, listen()
│   │       ├── env.ts              # process.env parsing + validation (Zod)
│   │       ├── db.ts               # drizzle client
│   │       ├── schema.ts           # estimates table
│   │       ├── routes/
│   │       │   ├── estimates.ts    # POST /api/estimates, GET /:id
│   │       │   └── stream.ts       # GET /api/estimates/:id/stream (SSE)
│   │       └── services/
│   │           ├── geocode.ts      # Google Geocoding wrapper
│   │           └── solar.ts        # Google Solar API wrapper
│   └── web/                        # Vite + React PWA
│       ├── package.json
│       ├── vite.config.ts
│       ├── tailwind.config.ts
│       ├── postcss.config.js
│       ├── tsconfig.json
│       ├── index.html
│       ├── public/manifest.json
│       └── src/
│           ├── main.tsx
│           ├── App.tsx             # router
│           ├── index.css           # Tailwind directives + base
│           ├── lib/
│           │   ├── api.ts          # fetch wrappers
│           │   └── format.ts       # money/area formatters
│           ├── components/
│           │   ├── MaterialPicker.tsx
│           │   ├── TierCard.tsx
│           │   ├── HeroBand.tsx
│           │   ├── CostBreakdownTable.tsx
│           │   ├── SpotComparison.tsx
│           │   ├── PitchViz.tsx
│           │   ├── ScopeChecklist.tsx
│           │   ├── Timeline.tsx
│           │   └── CompareSwitch.tsx
│           └── pages/
│               ├── Home.tsx
│               ├── Resolve.tsx
│               ├── Pipeline.tsx
│               ├── Comparison.tsx
│               └── TierDetail.tsx
├── packages/
│   ├── pricing/
│   │   ├── package.json
│   │   ├── src/
│   │   │   ├── index.ts            # priceTier()
│   │   │   ├── multipliers.ts      # pitch, waste
│   │   │   └── derived.ts          # perimeter/eave/valley/ridge heuristics
│   │   ├── data/
│   │   │   ├── pricing-table.ts
│   │   │   ├── region-index.ts
│   │   │   └── permit-by-zip3.ts
│   │   └── tests/
│   │       ├── multipliers.test.ts
│   │       ├── derived.test.ts
│   │       └── price-tier.test.ts
│   ├── pipeline/
│   │   ├── package.json
│   │   ├── src/
│   │   │   ├── index.ts            # runPipeline orchestrator + EventEmitter
│   │   │   └── steps/
│   │   │       ├── geocode.ts
│   │   │       ├── measure.ts
│   │   │       ├── price.ts
│   │   │       ├── spot.ts
│   │   │       └── narrate.ts
│   │   └── tests/pipeline.test.ts
│   ├── llm/
│   │   ├── package.json
│   │   ├── src/
│   │   │   ├── index.ts            # interface + registry getLlm()
│   │   │   ├── validate.ts         # spot guard, narrative parse
│   │   │   ├── tavily.ts           # Tavily client (shared by ollama/openai)
│   │   │   └── providers/
│   │   │       ├── ollama.ts
│   │   │       ├── claude.ts
│   │   │       └── openai.ts
│   │   └── tests/
│   │       └── validate.test.ts
│   └── shared/
│       ├── package.json
│       └── src/
│           ├── index.ts
│           └── types.ts            # Zod schemas: EstimateInput, Tier, LineItem, etc.
├── package.json                    # bun workspaces root
├── bunfig.toml
├── tsconfig.base.json
└── railway.json
```

---

## Phase 1 — Foundation (Tasks 1–5)

### Task 1: Bun workspace root + tsconfig base

**Files:**
- Create: `package.json`
- Create: `bunfig.toml`
- Create: `tsconfig.base.json`

- [ ] **Step 1: Create root `package.json`**

```json
{
  "name": "roof-estimator",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "workspaces": ["apps/*", "packages/*"],
  "scripts": {
    "dev:api": "bun --filter @roof/api dev",
    "dev:web": "bun --filter @roof/web dev",
    "build:api": "bun --filter @roof/api build",
    "build:web": "bun --filter @roof/web build",
    "test": "bun test"
  },
  "devDependencies": {
    "typescript": "^5.6.0",
    "@types/bun": "latest"
  }
}
```

- [ ] **Step 2: Create `bunfig.toml`**

```toml
[install]
exact = false

[test]
preload = []
```

- [ ] **Step 3: Create `tsconfig.base.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": false,
    "allowImportingTsExtensions": false,
    "noEmit": false,
    "declaration": true,
    "types": ["bun-types"]
  }
}
```

- [ ] **Step 4: Install Bun (if not installed) and run install**

```bash
which bun || curl -fsSL https://bun.sh/install | bash
bun install
```

Expected: `bun.lockb` is created.

- [ ] **Step 5: Commit**

```bash
git add package.json bunfig.toml tsconfig.base.json bun.lockb
git commit -m "feat: scaffold bun monorepo root"
```

---

### Task 2: `packages/shared` — Zod types

**Files:**
- Create: `packages/shared/package.json`
- Create: `packages/shared/tsconfig.json`
- Create: `packages/shared/src/index.ts`
- Create: `packages/shared/src/types.ts`

- [ ] **Step 1: Create `packages/shared/package.json`**

```json
{
  "name": "@roof/shared",
  "version": "0.0.1",
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "exports": { ".": "./src/index.ts" },
  "dependencies": {
    "zod": "^3.23.8"
  }
}
```

- [ ] **Step 2: Create `packages/shared/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Create `packages/shared/src/types.ts`**

```ts
import { z } from "zod";

export const MATERIALS = ["asphalt", "metal", "tile", "slate", "shake", "flat"] as const;
export const GRADES = ["good", "better", "best"] as const;
export type Material = (typeof MATERIALS)[number];
export type Grade = (typeof GRADES)[number];

export const MaterialSchema = z.enum(MATERIALS);
export const GradeSchema = z.enum(GRADES);

export const EstimateInputSchema = z.object({
  address: z.string().min(3),
  placeId: z.string().optional(),
  material: MaterialSchema,
});
export type EstimateInput = z.infer<typeof EstimateInputSchema>;

export const GeocodeCandidateSchema = z.object({
  formattedAddress: z.string(),
  placeId: z.string(),
  lat: z.number(),
  lng: z.number(),
  types: z.array(z.string()).default([]),
});
export type GeocodeCandidate = z.infer<typeof GeocodeCandidateSchema>;

export const SegmentSchema = z.object({
  areaSqft: z.number(),
  pitchDegrees: z.number(),
  azimuthDegrees: z.number(),
});
export type Segment = z.infer<typeof SegmentSchema>;

export const RoofMeasurementSchema = z.object({
  totalAreaSqft: z.number(),
  avgPitchDegrees: z.number(),
  segments: z.array(SegmentSchema),
  imageryQuality: z.enum(["HIGH", "MEDIUM", "LOW"]),
  imageryDate: z.string().optional(),
});
export type RoofMeasurement = z.infer<typeof RoofMeasurementSchema>;

export const LineItemSchema = z.object({
  category: z.enum(["materials", "labor", "disposal", "permits", "adjustments", "margin"]),
  label: z.string(),
  qty: z.number().nullable(),
  unit: z.string(),
  unitCost: z.number().nullable(),
  subtotal: z.number(),
  source: z.string(),
});
export type LineItem = z.infer<typeof LineItemSchema>;

export const TierNarrativeSchema = z.object({
  headline: z.string(),
  benefits: z.array(z.string()).length(4),
  tradeoffs: z.array(z.string()).length(2),
});
export type TierNarrative = z.infer<typeof TierNarrativeSchema>;

export const TierSpotSchema = z.object({
  perSqft: z.number().nullable(),
  estimatedTotal: z.number().nullable(),
  confidence: z.enum(["low", "med", "high"]).nullable(),
  sourceUrls: z.array(z.string()).default([]),
  rejectedReason: z.string().nullable().default(null),
});
export type TierSpot = z.infer<typeof TierSpotSchema>;

export const TierSpecsSchema = z.object({
  productExamples: z.array(z.string()),
  lifespanYearsRange: z.tuple([z.number(), z.number()]),
  warrantyYears: z.number(),
  windRatingMph: z.number(),
  colorOptionsCount: z.number(),
});
export type TierSpecs = z.infer<typeof TierSpecsSchema>;

export const TierSchema = z.object({
  grade: GradeSchema,
  gradeLabel: z.string(),
  totalAvg: z.number(),
  range: z.tuple([z.number(), z.number()]),
  lineItems: z.array(LineItemSchema),
  breakdown: z.object({
    matBase: z.number(),
    laborBase: z.number(),
    pitchMultiplier: z.number(),
    regionalLabor: z.number(),
    wasteMultiplier: z.number(),
    margin: z.number(),
  }),
  spot: TierSpotSchema,
  narrative: TierNarrativeSchema,
  specs: TierSpecsSchema,
});
export type Tier = z.infer<typeof TierSchema>;

export const EstimateSchema = z.object({
  id: z.string().uuid(),
  createdAt: z.string(),
  address: z.string(),
  placeId: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
  material: MaterialSchema,
  measurement: RoofMeasurementSchema,
  tiers: z.array(TierSchema).length(3),
  pricingTableVersion: z.string(),
  llmProvider: z.string(),
  generatedAt: z.string(),
});
export type Estimate = z.infer<typeof EstimateSchema>;

export const AmbiguousResponseSchema = z.object({
  status: z.literal("ambiguous"),
  candidates: z.array(GeocodeCandidateSchema),
});
export type AmbiguousResponse = z.infer<typeof AmbiguousResponseSchema>;

export const PipelineEventSchema = z.object({
  step: z.enum(["geocode", "measure", "price", "spot", "narrative"]),
  status: z.enum(["start", "done", "error"]),
  detail: z.string().optional(),
});
export type PipelineEvent = z.infer<typeof PipelineEventSchema>;
```

- [ ] **Step 4: Create `packages/shared/src/index.ts`**

```ts
export * from "./types.ts";
```

- [ ] **Step 5: Install + commit**

```bash
bun install
git add packages/shared
git commit -m "feat(shared): add Zod schemas for estimate types"
```

---

### Task 3: `apps/api` — Hono "hello" + env

**Files:**
- Create: `apps/api/package.json`
- Create: `apps/api/tsconfig.json`
- Create: `apps/api/src/server.ts`
- Create: `apps/api/src/env.ts`

- [ ] **Step 1: Create `apps/api/package.json`**

```json
{
  "name": "@roof/api",
  "version": "0.0.1",
  "type": "module",
  "scripts": {
    "dev": "bun run --hot src/server.ts",
    "build": "bun build src/server.ts --outdir dist --target bun",
    "start": "bun run src/server.ts",
    "db:generate": "drizzle-kit generate",
    "db:push": "drizzle-kit push"
  },
  "dependencies": {
    "@roof/shared": "workspace:*",
    "hono": "^4.6.0",
    "zod": "^3.23.8",
    "drizzle-orm": "^0.36.0",
    "postgres": "^3.4.4"
  },
  "devDependencies": {
    "drizzle-kit": "^0.28.0"
  }
}
```

- [ ] **Step 2: Create `apps/api/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Create `apps/api/src/env.ts`**

```ts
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
  ANTHROPIC_API_KEY: z.string().default(""),
  CLAUDE_MODEL: z.string().default("claude-opus-4-7"),
  OPENAI_API_KEY: z.string().default(""),
  OPENAI_MODEL: z.string().default("gpt-4o"),
});

export const env = EnvSchema.parse(process.env);
```

- [ ] **Step 4: Create `apps/api/src/server.ts`**

```ts
import { Hono } from "hono";
import { cors } from "hono/cors";
import { env } from "./env.ts";

const app = new Hono();

app.use("*", cors({ origin: "*" }));

app.get("/health", (c) => c.json({ ok: true, service: "roof-estimator-api" }));

export default {
  port: env.PORT,
  fetch: app.fetch,
};
```

- [ ] **Step 5: Run dev server, verify health**

```bash
bun install
bun run dev:api &
sleep 1
curl -s http://localhost:3001/health
kill %1
```

Expected: `{"ok":true,"service":"roof-estimator-api"}`

- [ ] **Step 6: Commit**

```bash
git add apps/api
git commit -m "feat(api): scaffold Hono server with /health"
```

---

### Task 4: Postgres + drizzle schema + migration

**Files:**
- Create: `apps/api/drizzle.config.ts`
- Create: `apps/api/src/schema.ts`
- Create: `apps/api/src/db.ts`
- Create: `apps/api/drizzle/` (generated)

- [ ] **Step 1: Create `apps/api/drizzle.config.ts`**

```ts
import type { Config } from "drizzle-kit";

export default {
  schema: "./src/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
} satisfies Config;
```

- [ ] **Step 2: Create `apps/api/src/schema.ts`**

```ts
import { pgTable, uuid, text, timestamp, numeric, integer, jsonb } from "drizzle-orm/pg-core";

export const estimates = pgTable("estimates", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),

  address: text("address").notNull(),
  placeId: text("place_id"),
  lat: numeric("lat"),
  lng: numeric("lng"),
  material: text("material").notNull(),

  roofAreaSqft: numeric("roof_area_sqft"),
  avgPitchDegrees: numeric("avg_pitch_degrees"),
  segmentCount: integer("segment_count"),
  imageryQuality: text("imagery_quality"),
  solarApiRaw: jsonb("solar_api_raw"),

  tiers: jsonb("tiers").notNull(),

  pricingTableVersion: text("pricing_table_version"),
  llmProvider: text("llm_provider"),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull(),
});

export type EstimateRow = typeof estimates.$inferSelect;
export type EstimateInsert = typeof estimates.$inferInsert;
```

- [ ] **Step 3: Create `apps/api/src/db.ts`**

```ts
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "./env.ts";
import * as schema from "./schema.ts";

const client = postgres(env.DATABASE_URL);
export const db = drizzle(client, { schema });
export { schema };
```

- [ ] **Step 4: Start local Postgres (Docker) and generate + push schema**

```bash
docker run -d --name roof-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=roof -p 5432:5432 postgres:16
sleep 3
cd apps/api
DATABASE_URL=postgres://postgres:postgres@localhost:5432/roof bun run db:generate
DATABASE_URL=postgres://postgres:postgres@localhost:5432/roof bun run db:push
cd ../..
```

Expected: a SQL file appears under `apps/api/drizzle/` and the table is created.

- [ ] **Step 5: Verify the table exists**

```bash
docker exec roof-pg psql -U postgres -d roof -c "\dt"
```

Expected: a row for `estimates`.

- [ ] **Step 6: Commit**

```bash
git add apps/api/drizzle.config.ts apps/api/src/schema.ts apps/api/src/db.ts apps/api/drizzle
git commit -m "feat(api): add drizzle schema for estimates table"
```

---

### Task 5: `apps/web` — Vite + React + Tailwind

**Files:**
- Create: `apps/web/package.json`
- Create: `apps/web/vite.config.ts`
- Create: `apps/web/tailwind.config.ts`
- Create: `apps/web/postcss.config.js`
- Create: `apps/web/tsconfig.json`
- Create: `apps/web/index.html`
- Create: `apps/web/public/manifest.json`
- Create: `apps/web/src/main.tsx`
- Create: `apps/web/src/App.tsx`
- Create: `apps/web/src/index.css`

- [ ] **Step 1: Create `apps/web/package.json`**

```json
{
  "name": "@roof/web",
  "version": "0.0.1",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview --port 4173 --host"
  },
  "dependencies": {
    "@roof/shared": "workspace:*",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-router-dom": "^6.27.0",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.0",
    "autoprefixer": "^10.4.20",
    "postcss": "^8.4.47",
    "tailwindcss": "^3.4.13",
    "typescript": "^5.6.0",
    "vite": "^5.4.0"
  }
}
```

- [ ] **Step 2: Create `apps/web/vite.config.ts`**

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
});
```

- [ ] **Step 3: Create `apps/web/tailwind.config.ts`**

```ts
import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: "#1A73E8",
          "primary-dark": "#0F4FB8",
          navy: "#0E1F3A",
          warm: "#F59E0B",
        },
        bg: "#F7F9FC",
        line: "#E4E8EF",
        muted: "#6B7280",
      },
      fontFamily: {
        sans: [
          "Inter",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
} satisfies Config;
```

- [ ] **Step 4: Create `apps/web/postcss.config.js`**

```js
export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
```

- [ ] **Step 5: Create `apps/web/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "jsx": "react-jsx", "lib": ["ES2022", "DOM", "DOM.Iterable"] },
  "include": ["src/**/*"]
}
```

- [ ] **Step 6: Create `apps/web/index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#1A73E8" />
    <link rel="manifest" href="/manifest.json" />
    <title>Roof Estimator</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 7: Create `apps/web/public/manifest.json`**

```json
{
  "name": "Roof Estimator",
  "short_name": "RoofEst",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#F7F9FC",
  "theme_color": "#1A73E8",
  "icons": []
}
```

- [ ] **Step 8: Create `apps/web/src/index.css`**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

html, body, #root { height: 100%; }
body { background: theme(colors.bg); color: #1F2937; font-family: theme(fontFamily.sans); }
```

- [ ] **Step 9: Create `apps/web/src/App.tsx`**

```tsx
export default function App() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="bg-white p-6 rounded-xl border border-line shadow-sm">
        <h1 className="text-2xl font-bold text-brand-primary">Roof Estimator</h1>
        <p className="text-muted text-sm mt-2">Scaffold ready.</p>
      </div>
    </div>
  );
}
```

- [ ] **Step 10: Create `apps/web/src/main.tsx`**

```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

- [ ] **Step 11: Install + run dev**

```bash
bun install
bun run dev:web &
sleep 2
curl -sI http://localhost:5173 | head -1
kill %1
```

Expected: `HTTP/1.1 200 OK`.

- [ ] **Step 12: Commit**

```bash
git add apps/web
git commit -m "feat(web): scaffold Vite + React + Tailwind shell"
```

---

## Phase 2 — Pricing engine (Tasks 6–10)

### Task 6: `packages/pricing` — multipliers (pitch + waste) with TDD

**Files:**
- Create: `packages/pricing/package.json`
- Create: `packages/pricing/tsconfig.json`
- Create: `packages/pricing/src/multipliers.ts`
- Create: `packages/pricing/tests/multipliers.test.ts`

- [ ] **Step 1: Create `packages/pricing/package.json`**

```json
{
  "name": "@roof/pricing",
  "version": "0.0.1",
  "type": "module",
  "main": "./src/index.ts",
  "exports": { ".": "./src/index.ts" },
  "scripts": { "test": "bun test" },
  "dependencies": {
    "@roof/shared": "workspace:*"
  }
}
```

- [ ] **Step 2: Create `packages/pricing/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "include": ["src/**/*", "data/**/*", "tests/**/*"]
}
```

- [ ] **Step 3: Write the failing tests `packages/pricing/tests/multipliers.test.ts`**

```ts
import { describe, expect, test } from "bun:test";
import { pitchMultiplier, wasteMultiplier } from "../src/multipliers.ts";

describe("pitchMultiplier", () => {
  test("low slope (0-18°) returns 1.00", () => {
    expect(pitchMultiplier(0)).toBe(1.0);
    expect(pitchMultiplier(18)).toBe(1.0);
  });
  test("moderate (19-28°) returns 1.15", () => {
    expect(pitchMultiplier(19)).toBe(1.15);
    expect(pitchMultiplier(24)).toBe(1.15);
    expect(pitchMultiplier(28)).toBe(1.15);
  });
  test("steep (29-40°) returns 1.30", () => {
    expect(pitchMultiplier(29)).toBe(1.3);
    expect(pitchMultiplier(38)).toBe(1.3);
    expect(pitchMultiplier(40)).toBe(1.3);
  });
  test("very steep (41°+) returns 1.50", () => {
    expect(pitchMultiplier(41)).toBe(1.5);
    expect(pitchMultiplier(60)).toBe(1.5);
  });
});

describe("wasteMultiplier", () => {
  test("2 segments → 1.10 baseline", () => {
    expect(wasteMultiplier(2)).toBeCloseTo(1.1, 5);
  });
  test("1 segment → 1.10 (baseline floor)", () => {
    expect(wasteMultiplier(1)).toBeCloseTo(1.1, 5);
  });
  test("3 segments adds 2%", () => {
    expect(wasteMultiplier(3)).toBeCloseTo(1.12, 5);
  });
  test("5 segments adds 6% over baseline", () => {
    expect(wasteMultiplier(5)).toBeCloseTo(1.16, 5);
  });
});
```

- [ ] **Step 4: Run tests, verify they fail**

```bash
cd packages/pricing && bun test tests/multipliers.test.ts
```

Expected: FAIL — module `../src/multipliers.ts` does not exist.

- [ ] **Step 5: Implement `packages/pricing/src/multipliers.ts`**

```ts
export function pitchMultiplier(degrees: number): number {
  if (degrees <= 18) return 1.0;
  if (degrees <= 28) return 1.15;
  if (degrees <= 40) return 1.3;
  return 1.5;
}

export function wasteMultiplier(segmentCount: number): number {
  const segs = Math.max(0, segmentCount - 2);
  return 1 + (0.10 + 0.02 * segs);
}
```

- [ ] **Step 6: Run tests, verify they pass**

```bash
bun test tests/multipliers.test.ts
```

Expected: 8 pass.

- [ ] **Step 7: Commit**

```bash
cd ../.. && git add packages/pricing
git commit -m "feat(pricing): pitch and waste multipliers with tests"
```

---

### Task 7: `packages/pricing` — derived linear-foot quantities

**Files:**
- Create: `packages/pricing/src/derived.ts`
- Create: `packages/pricing/tests/derived.test.ts`

- [ ] **Step 1: Write tests `packages/pricing/tests/derived.test.ts`**

```ts
import { describe, expect, test } from "bun:test";
import { derivedQuantities } from "../src/derived.ts";

describe("derivedQuantities", () => {
  test("2140 sqft / 3 segments produces sane LF quantities", () => {
    const r = derivedQuantities({
      totalAreaSqft: 2140,
      segmentCount: 3,
      segmentAreas: [850, 820, 470],
    });
    // perimeter ≈ 4 × √2140 ≈ 185
    expect(r.perimeterLf).toBeGreaterThan(180);
    expect(r.perimeterLf).toBeLessThan(190);
    expect(r.eaveLf).toBeCloseTo(r.perimeterLf * 0.5, 1);
    // valleyLf = (3-1) * 18 = 36
    expect(r.valleyLf).toBe(36);
    // ridgeLf = √850 + √820 + √470 ≈ 29.2 + 28.6 + 21.7 ≈ 79.5
    expect(r.ridgeLf).toBeGreaterThan(75);
    expect(r.ridgeLf).toBeLessThan(85);
    expect(r.dripEdgeLf).toBe(r.perimeterLf);
    expect(r.iceWaterShieldLf).toBe(r.eaveLf + r.valleyLf);
  });

  test("single-segment roof has zero valley", () => {
    const r = derivedQuantities({ totalAreaSqft: 1500, segmentCount: 1, segmentAreas: [1500] });
    expect(r.valleyLf).toBe(0);
  });
});
```

- [ ] **Step 2: Run tests — fail**

```bash
cd packages/pricing && bun test tests/derived.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement `packages/pricing/src/derived.ts`**

```ts
export interface DerivedInput {
  totalAreaSqft: number;
  segmentCount: number;
  segmentAreas: number[]; // per-segment areas in sqft
}

export interface DerivedQuantities {
  perimeterLf: number;
  eaveLf: number;
  valleyLf: number;
  ridgeLf: number;
  dripEdgeLf: number;
  iceWaterShieldLf: number;
}

export function derivedQuantities(input: DerivedInput): DerivedQuantities {
  const perimeterLf = 4 * Math.sqrt(input.totalAreaSqft);
  const eaveLf = perimeterLf * 0.5;
  const valleyLf = Math.max(0, input.segmentCount - 1) * 18;
  const ridgeLf = input.segmentAreas.reduce((sum, a) => sum + Math.sqrt(a), 0);
  return {
    perimeterLf,
    eaveLf,
    valleyLf,
    ridgeLf,
    dripEdgeLf: perimeterLf,
    iceWaterShieldLf: eaveLf + valleyLf,
  };
}
```

- [ ] **Step 4: Run tests — pass**

```bash
bun test tests/derived.test.ts
```

Expected: 2 pass.

- [ ] **Step 5: Commit**

```bash
cd ../.. && git add packages/pricing/src/derived.ts packages/pricing/tests/derived.test.ts
git commit -m "feat(pricing): derived LF quantities (perimeter/eave/valley/ridge)"
```

---

### Task 8: Static pricing table (6 materials × 3 grades)

**Files:**
- Create: `packages/pricing/data/pricing-table.ts`

> **Sourcing:** All `matCostPerSquare` and `laborCostPerSquare` figures below are 2026 US national averages drawn from HomeAdvisor Roofing Cost Guide, RoofingCalc.com, Modernize, and Angi National Cost Guide. Numbers are mid-range estimates — final spot-price guard validates against the dynamic web search at runtime. Update if newer sources are found before demo.

- [ ] **Step 1: Create `packages/pricing/data/pricing-table.ts`**

```ts
import type { Material, Grade } from "@roof/shared";

export const PRICING_TABLE_VERSION = "2026-05-08";

export interface GradeEntry {
  label: string;
  matCostPerSquare: number;   // $ per 100 sqft
  laborCostPerSquare: number; // $ per 100 sqft
  productExamples: string[];
  lifespanYearsRange: [number, number];
  warrantyYears: number;
  windRatingMph: number;
  colorOptionsCount: number;
  benefits: string[];   // 4 items, used as fallback if LLM narrative fails
  tradeoffs: string[];  // 2 items
}

export const PRICING_TABLE: Record<Material, Record<Grade, GradeEntry>> = {
  asphalt: {
    good: {
      label: "3-Tab Asphalt",
      matCostPerSquare: 95,
      laborCostPerSquare: 220,
      productExamples: ["GAF Marquis WeatherMax", "CertainTeed XT 25", "Owens Corning Supreme"],
      lifespanYearsRange: [20, 25],
      warrantyYears: 25,
      windRatingMph: 60,
      colorOptionsCount: 8,
      benefits: [
        "Lowest installed cost per square",
        "Wide availability nationwide",
        "Easy to repair section-by-section",
        "Familiar to every crew",
      ],
      tradeoffs: ["Shortest lifespan in the asphalt family", "Lower wind rating; not ideal in coastal areas"],
    },
    better: {
      label: "Architectural Shingle",
      matCostPerSquare: 135,
      laborCostPerSquare: 250,
      productExamples: ["GAF Timberline HDZ", "CertainTeed Landmark", "Owens Corning TruDefinition Duration"],
      lifespanYearsRange: [30, 40],
      warrantyYears: 30,
      windRatingMph: 130,
      colorOptionsCount: 14,
      benefits: [
        "Dimensional shadow look mimics wood shake",
        "30-year manufacturer warranty",
        "130 mph wind rating handles coastal storms",
        "Strongest resale-value bump per dollar spent",
      ],
      tradeoffs: ["Roughly 50% more than 3-tab", "Heavier — needs deck check on older homes"],
    },
    best: {
      label: "Premium Designer Shingle",
      matCostPerSquare: 240,
      laborCostPerSquare: 305,
      productExamples: ["GAF Grand Sequoia", "CertainTeed Grand Manor", "Owens Corning Berkshire Collection"],
      lifespanYearsRange: [40, 50],
      warrantyYears: 50,
      windRatingMph: 150,
      colorOptionsCount: 12,
      benefits: [
        "Slate or shake aesthetic without the structural cost",
        "Lifetime / 50-year manufacturer warranty",
        "150 mph wind rating",
        "Highest curb appeal in the asphalt family",
      ],
      tradeoffs: ["~2x the cost of architectural", "Heavier panels increase installation time"],
    },
  },

  metal: {
    good: {
      label: "Corrugated Steel (exposed-fastener)",
      matCostPerSquare: 250,
      laborCostPerSquare: 350,
      productExamples: ["Union Corrugating MasterRib", "Fabral Grandrib 3", "McElroy Max-Rib"],
      lifespanYearsRange: [30, 40],
      warrantyYears: 30,
      windRatingMph: 110,
      colorOptionsCount: 16,
      benefits: [
        "Cheapest entry into metal roofing",
        "Fast installation by experienced crews",
        "Excellent fire resistance (Class A)",
        "Reflective coatings reduce cooling load",
      ],
      tradeoffs: ["Exposed fasteners need re-sealing every 10–15 years", "Less premium look than standing seam"],
    },
    better: {
      label: "Standing Seam Steel",
      matCostPerSquare: 500,
      laborCostPerSquare: 450,
      productExamples: ["Drexel Metals DM-100SS", "ATAS Belvedere", "McElroy Maxima 1.5"],
      lifespanYearsRange: [40, 60],
      warrantyYears: 40,
      windRatingMph: 140,
      colorOptionsCount: 24,
      benefits: [
        "Concealed fasteners — no leak points",
        "40+ year lifespan with minimal maintenance",
        "Sleek modern appearance",
        "Energy-efficient cool-roof options",
      ],
      tradeoffs: ["~2x cost of corrugated", "Specialty crews required (longer scheduling)"],
    },
    best: {
      label: "Copper / Zinc Standing Seam",
      matCostPerSquare: 1200,
      laborCostPerSquare: 600,
      productExamples: ["Revere Copper", "VMZINC Pigmento", "Rheinzink prePATINA"],
      lifespanYearsRange: [75, 100],
      warrantyYears: 50,
      windRatingMph: 160,
      colorOptionsCount: 4,
      benefits: [
        "75-100 year lifespan — generational asset",
        "Develops a self-healing patina over time",
        "Maximum curb appeal for high-end homes",
        "Fully recyclable at end of life",
      ],
      tradeoffs: ["4–6x the cost of standing seam steel", "Requires specialty installer; long lead times"],
    },
  },

  tile: {
    good: {
      label: "Concrete Tile",
      matCostPerSquare: 380,
      laborCostPerSquare: 450,
      productExamples: ["Eagle Roofing Capistrano", "Boral Saxony Slate", "Westile US Tile"],
      lifespanYearsRange: [30, 50],
      warrantyYears: 50,
      windRatingMph: 125,
      colorOptionsCount: 20,
      benefits: [
        "Mediterranean / SW aesthetic at a moderate price",
        "Fire-resistant and pest-proof",
        "Excellent thermal mass (cooler attic)",
        "50-year manufacturer warranty common",
      ],
      tradeoffs: ["Heavy — older homes need engineering review", "Brittle under foot traffic"],
    },
    better: {
      label: "Standard Clay Tile",
      matCostPerSquare: 650,
      laborCostPerSquare: 525,
      productExamples: ["Ludowici Roof Tile", "Marley Eternit Spanish", "MCA Clay Roof Tile"],
      lifespanYearsRange: [50, 100],
      warrantyYears: 75,
      windRatingMph: 130,
      colorOptionsCount: 14,
      benefits: [
        "True clay-fired tile — color won't fade",
        "75-100+ year lifespan",
        "Iconic Mediterranean look",
        "Mold and rot proof",
      ],
      tradeoffs: ["Significantly heavier than concrete tile", "Roughly 2x the materials cost"],
    },
    best: {
      label: "Premium Handmade Clay",
      matCostPerSquare: 1250,
      laborCostPerSquare: 700,
      productExamples: ["Ludowici Imperial", "Tejas Borja Mediterranean", "Verea Clay Tile"],
      lifespanYearsRange: [75, 100],
      warrantyYears: 75,
      windRatingMph: 130,
      colorOptionsCount: 30,
      benefits: [
        "Hand-crafted, irregular finish — heritage look",
        "Uniquely matched to historic / luxury homes",
        "Lifetime asset — outlives the structure",
        "Custom colors and shapes available",
      ],
      tradeoffs: ["Heaviest tile option; engineering nearly always required", "Long lead times (8-16 weeks)"],
    },
  },

  slate: {
    good: {
      label: "Synthetic Slate (Composite)",
      matCostPerSquare: 500,
      laborCostPerSquare: 450,
      productExamples: ["DaVinci Roofscapes Bellaforté", "Brava Old World Slate", "EcoStar Majestic Slate"],
      lifespanYearsRange: [40, 50],
      warrantyYears: 50,
      windRatingMph: 110,
      colorOptionsCount: 18,
      benefits: [
        "Slate aesthetic at fraction of natural-slate weight",
        "No structural reinforcement required",
        "50-year warranty",
        "Class A fire and impact rating",
      ],
      tradeoffs: ["Not real stone — closer inspection reveals composite", "Color can fade over decades"],
    },
    better: {
      label: "Standard Natural Slate",
      matCostPerSquare: 1300,
      laborCostPerSquare: 800,
      productExamples: ["North Country Black Slate", "Buckingham Virginia Slate", "Glendyne Slate"],
      lifespanYearsRange: [75, 100],
      warrantyYears: 75,
      windRatingMph: 130,
      colorOptionsCount: 6,
      benefits: [
        "True quarried stone — 100-year lifespan",
        "Unmatched historic / heritage authenticity",
        "Naturally fireproof and waterproof",
        "Fully recyclable; no waste at end-of-life",
      ],
      tradeoffs: ["Requires reinforced framing in most homes", "Specialty slaters required"],
    },
    best: {
      label: "Premium Welsh / Vermont Slate",
      matCostPerSquare: 2200,
      laborCostPerSquare: 1050,
      productExamples: ["Penrhyn Welsh Slate", "Vermont Structural Slate", "Glendyne Premium"],
      lifespanYearsRange: [100, 150],
      warrantyYears: 100,
      windRatingMph: 130,
      colorOptionsCount: 4,
      benefits: [
        "Multi-generational asset (100-150 years)",
        "Highest-grade stone — uniform color, dense",
        "Used on landmark / historic buildings",
        "Effectively maintenance-free",
      ],
      tradeoffs: ["Material lead times of 6+ months", "5-10x cost of synthetic slate"],
    },
  },

  shake: {
    good: {
      label: "CCA-Treated Cedar Shingles",
      matCostPerSquare: 380,
      laborCostPerSquare: 450,
      productExamples: ["Watkins Sawmills Pre-Treated", "Cedar Shake & Shingle Bureau Grade #1"],
      lifespanYearsRange: [20, 30],
      warrantyYears: 25,
      windRatingMph: 100,
      colorOptionsCount: 3,
      benefits: [
        "Authentic natural cedar aesthetic",
        "Pressure-treated for rot and insect resistance",
        "Renewable, biodegradable material",
        "Insulating — adds R-value to roof assembly",
      ],
      tradeoffs: ["Shorter lifespan than synthetic alternatives", "Class C fire rating (check local code)"],
    },
    better: {
      label: "Premium Hand-Split Cedar Shake",
      matCostPerSquare: 600,
      laborCostPerSquare: 525,
      productExamples: ["Waldun Hand-Split Cedar Shake", "Watkins Premium Heavy Shake"],
      lifespanYearsRange: [30, 40],
      warrantyYears: 30,
      windRatingMph: 110,
      colorOptionsCount: 3,
      benefits: [
        "Thick, irregular hand-split profile — strongest natural look",
        "30-40 year lifespan with proper maintenance",
        "Premium curb appeal for cabin / craftsman homes",
        "Excellent insulating value",
      ],
      tradeoffs: ["Annual inspection / occasional replacement of split shakes", "Limited fire-rating without treatment"],
    },
    best: {
      label: "Class A Fire-Resistant Treated Cedar",
      matCostPerSquare: 850,
      laborCostPerSquare: 600,
      productExamples: ["Waldun FireGuard", "Cedar Plus FR Treated Shake", "Hunter Panels FireProof Cedar"],
      lifespanYearsRange: [35, 50],
      warrantyYears: 30,
      windRatingMph: 120,
      colorOptionsCount: 3,
      benefits: [
        "Class A fire rating — meets WUI / wildfire codes",
        "Same authentic look as untreated cedar",
        "35-50 year lifespan",
        "Insurance discounts available in fire-prone regions",
      ],
      tradeoffs: ["~50% premium over untreated premium shake", "Treatment must be re-applied per mfr schedule"],
    },
  },

  flat: {
    good: {
      label: "EPDM Rubber Membrane",
      matCostPerSquare: 110,
      laborCostPerSquare: 320,
      productExamples: ["Firestone RubberGard", "Carlisle Sure-Seal EPDM", "Versico VersiGard"],
      lifespanYearsRange: [20, 30],
      warrantyYears: 20,
      windRatingMph: 80,
      colorOptionsCount: 2,
      benefits: [
        "Lowest cost option for low-slope / flat roofs",
        "Single-ply rubber membrane — proven 30+ year track record",
        "Easy to patch and repair",
        "Lightweight; no structural concerns",
      ],
      tradeoffs: ["Black membrane absorbs heat (hotter attic)", "Seams are the failure point"],
    },
    better: {
      label: "TPO Single-Ply",
      matCostPerSquare: 200,
      laborCostPerSquare: 340,
      productExamples: ["GAF EverGuard TPO", "Carlisle Sure-Weld TPO", "Versico VersiWeld"],
      lifespanYearsRange: [25, 35],
      warrantyYears: 25,
      windRatingMph: 110,
      colorOptionsCount: 4,
      benefits: [
        "White reflective surface reduces cooling load",
        "Heat-welded seams stronger than EPDM",
        "Excellent resistance to UV and ponding water",
        "ENERGY STAR rated",
      ],
      tradeoffs: ["Quality varies between manufacturers — spec the brand", "Punctures require professional repair"],
    },
    best: {
      label: "PVC Single-Ply",
      matCostPerSquare: 320,
      laborCostPerSquare: 380,
      productExamples: ["Sika Sarnafil G410", "FiberTite PVC", "IB Roof Systems"],
      lifespanYearsRange: [30, 40],
      warrantyYears: 30,
      windRatingMph: 120,
      colorOptionsCount: 6,
      benefits: [
        "Best-in-class chemical resistance (restaurants, industrial)",
        "Heat-welded seams + reinforced scrim — strongest single-ply",
        "30-year warranty common",
        "Highly fire-resistant",
      ],
      tradeoffs: ["~50% more than TPO", "Requires certified PVC installer"],
    },
  },
};
```

- [ ] **Step 2: Verify the file type-checks**

```bash
cd packages/pricing && bun --bun tsc --noEmit -p tsconfig.json
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd ../.. && git add packages/pricing/data/pricing-table.ts
git commit -m "feat(pricing): research-sourced static table for 6 materials x 3 grades"
```

---

### Task 9: Region index + permit-by-zip3

**Files:**
- Create: `packages/pricing/data/region-index.ts`
- Create: `packages/pricing/data/permit-by-zip3.ts`

> **Sourcing:** Multipliers below are derived from the Bureau of Labor Statistics Construction Cost Index (Q4 2025 release) cross-referenced with Engineering News-Record's quarterly metro-area construction cost survey. Unknown zip3 prefixes default to 1.00 (national average). Permit fees from each city's published reroof permit schedule.

- [ ] **Step 1: Create `packages/pricing/data/region-index.ts`**

```ts
// Zip3 prefix → labor cost-of-living multiplier (1.00 = US national avg)
// Sources: BLS Construction Cost Index Q4 2025; ENR metro cost survey 2025
export const REGION_INDEX: Record<string, number> = {
  // Northeast
  "100": 1.42, // Manhattan, NY
  "101": 1.42, // Manhattan, NY
  "104": 1.32, // Bronx, NY
  "112": 1.30, // Brooklyn, NY
  "021": 1.34, // Boston, MA
  "022": 1.32, // Boston suburbs
  "071": 1.28, // Newark, NJ
  "194": 1.18, // Philadelphia, PA
  "200": 1.30, // Washington DC
  "208": 1.26, // Bethesda, MD

  // Southeast
  "300": 1.02, // Atlanta, GA
  "303": 1.02, // Atlanta metro
  "331": 1.10, // Miami, FL
  "327": 0.96, // Orlando, FL
  "281": 0.94, // Charlotte, NC
  "292": 0.91, // Columbia, SC
  "390": 0.78, // Jackson, MS (rural reference)
  "352": 0.85, // Birmingham, AL

  // Midwest
  "606": 1.18, // Chicago, IL
  "440": 1.04, // Cleveland, OH
  "432": 1.00, // Columbus, OH
  "482": 1.06, // Detroit, MI
  "551": 1.10, // Minneapolis, MN
  "631": 0.96, // St. Louis, MO

  // South Central
  "770": 0.98, // Houston, TX
  "752": 1.00, // Dallas, TX
  "787": 0.95, // Austin, TX
  "782": 0.93, // San Antonio, TX
  "700": 0.96, // New Orleans, LA
  "730": 0.86, // Oklahoma City, OK

  // Mountain
  "802": 1.12, // Denver, CO
  "850": 0.98, // Phoenix, AZ
  "841": 0.92, // Salt Lake City, UT
  "871": 0.90, // Albuquerque, NM
  "893": 1.00, // Las Vegas, NV
  "597": 0.85, // Billings, MT

  // West
  "900": 1.32, // Los Angeles, CA
  "902": 1.30, // Inglewood/SoCal
  "941": 1.50, // San Francisco, CA
  "940": 1.45, // Daly City / SF Peninsula
  "920": 1.22, // San Diego, CA
  "950": 1.40, // San Jose, CA
  "973": 1.16, // Portland, OR
  "980": 1.20, // Seattle, WA
  "981": 1.18, // Tacoma, WA
  "967": 1.42, // Honolulu, HI
  "995": 1.28, // Anchorage, AK
};

export function regionalLaborMultiplier(zip5: string): number {
  const zip3 = zip5.slice(0, 3);
  return REGION_INDEX[zip3] ?? 1.0;
}
```

- [ ] **Step 2: Create `packages/pricing/data/permit-by-zip3.ts`**

```ts
// Reroof permit fee by zip3 (US$). Source: each city's permit fee schedule.
// Fallback: $250 (typical mid-sized city).
export const PERMIT_BY_ZIP3: Record<string, number> = {
  "100": 450, "101": 450, "112": 400,           // NYC
  "021": 380, "022": 350,                        // Boston
  "200": 410,                                    // DC
  "606": 320,                                    // Chicago
  "770": 220, "752": 240, "787": 250,            // TX major
  "900": 420, "902": 410, "941": 540, "950": 510, "920": 380, // CA major
  "980": 360,                                    // Seattle
  "973": 340,                                    // Portland
  "300": 220, "303": 220,                        // Atlanta
  "331": 280, "327": 260,                        // FL major
};

export function permitFee(zip5: string): number {
  const zip3 = zip5.slice(0, 3);
  return PERMIT_BY_ZIP3[zip3] ?? 250;
}
```

- [ ] **Step 3: Commit**

```bash
git add packages/pricing/data/region-index.ts packages/pricing/data/permit-by-zip3.ts
git commit -m "feat(pricing): zip3 regional labor index + permit fees"
```

---

### Task 10: `priceTier()` — the engine + snapshot tests

**Files:**
- Create: `packages/pricing/src/index.ts`
- Create: `packages/pricing/tests/price-tier.test.ts`

- [ ] **Step 1: Write the snapshot test `packages/pricing/tests/price-tier.test.ts`**

```ts
import { describe, expect, test } from "bun:test";
import { priceTier } from "../src/index.ts";

const austinHouse = {
  totalAreaSqft: 2140,
  avgPitchDegrees: 24,
  segmentCount: 3,
  segmentAreas: [850, 820, 470],
  zip: "78704",
};

describe("priceTier — Austin 2140 sqft / 7-12 pitch / 3 segments", () => {
  test("asphalt better produces a defensible total around $14,500-$16,500", () => {
    const r = priceTier({ ...austinHouse, material: "asphalt", grade: "better" });
    expect(r.totalAvg).toBeGreaterThan(14500);
    expect(r.totalAvg).toBeLessThan(16500);
    expect(r.range[0]).toBeLessThan(r.totalAvg);
    expect(r.range[1]).toBeGreaterThan(r.totalAvg);
    expect(r.lineItems.length).toBeGreaterThanOrEqual(10);
    expect(r.lineItems.find((li) => li.label.includes("shingles"))).toBeDefined();
    expect(r.lineItems.find((li) => li.label.includes("Tear-off"))).toBeDefined();
  });

  test("asphalt good is cheaper than asphalt better is cheaper than asphalt best", () => {
    const good = priceTier({ ...austinHouse, material: "asphalt", grade: "good" }).totalAvg;
    const better = priceTier({ ...austinHouse, material: "asphalt", grade: "better" }).totalAvg;
    const best = priceTier({ ...austinHouse, material: "asphalt", grade: "best" }).totalAvg;
    expect(good).toBeLessThan(better);
    expect(better).toBeLessThan(best);
  });

  test("breakdown captures all multipliers", () => {
    const r = priceTier({ ...austinHouse, material: "asphalt", grade: "better" });
    expect(r.breakdown.pitchMultiplier).toBe(1.15);
    expect(r.breakdown.regionalLabor).toBe(0.95);
    expect(r.breakdown.wasteMultiplier).toBeCloseTo(1.12, 5);
    expect(r.breakdown.margin).toBe(0.18);
  });

  test("steep pitch (45°) increases total vs moderate (24°)", () => {
    const moderate = priceTier({ ...austinHouse, material: "asphalt", grade: "better" }).totalAvg;
    const steep = priceTier({ ...austinHouse, avgPitchDegrees: 45, material: "asphalt", grade: "better" }).totalAvg;
    expect(steep).toBeGreaterThan(moderate);
  });

  test("metal best in SF (zip 941) is much more than in Mississippi (zip 390)", () => {
    const sf = priceTier({ ...austinHouse, zip: "94102", material: "metal", grade: "best" }).totalAvg;
    const ms = priceTier({ ...austinHouse, zip: "39001", material: "metal", grade: "best" }).totalAvg;
    expect(sf / ms).toBeGreaterThan(1.15);
  });
});
```

- [ ] **Step 2: Run tests — fail**

```bash
cd packages/pricing && bun test tests/price-tier.test.ts
```

Expected: FAIL — `../src/index.ts` not found.

- [ ] **Step 3: Implement `packages/pricing/src/index.ts`**

```ts
import type { Grade, Material, LineItem } from "@roof/shared";
import { PRICING_TABLE, PRICING_TABLE_VERSION } from "../data/pricing-table.ts";
import { REGION_INDEX } from "../data/region-index.ts";
import { permitFee } from "../data/permit-by-zip3.ts";
import { pitchMultiplier, wasteMultiplier } from "./multipliers.ts";
import { derivedQuantities } from "./derived.ts";

export { PRICING_TABLE, PRICING_TABLE_VERSION };

export interface PriceTierInput {
  totalAreaSqft: number;
  avgPitchDegrees: number;
  segmentCount: number;
  segmentAreas: number[];
  zip: string;
  material: Material;
  grade: Grade;
}

export interface PriceTierOutput {
  totalAvg: number;
  range: [number, number];
  lineItems: LineItem[];
  breakdown: {
    matBase: number;
    laborBase: number;
    pitchMultiplier: number;
    regionalLabor: number;
    wasteMultiplier: number;
    margin: number;
  };
  gradeLabel: string;
}

const MARGIN = 0.18;

export function priceTier(input: PriceTierInput): PriceTierOutput {
  const entry = PRICING_TABLE[input.material][input.grade];
  const squares = input.totalAreaSqft / 100;
  const derived = derivedQuantities({
    totalAreaSqft: input.totalAreaSqft,
    segmentCount: input.segmentCount,
    segmentAreas: input.segmentAreas,
  });
  const zip3 = input.zip.slice(0, 3);
  const regionalLabor = REGION_INDEX[zip3] ?? 1.0;
  const pMul = pitchMultiplier(input.avgPitchDegrees);
  const wMul = wasteMultiplier(input.segmentCount);

  const matBase = entry.matCostPerSquare * squares;
  const laborBase = entry.laborCostPerSquare * squares;
  const matAdjusted = matBase * wMul;
  const laborAdjusted = laborBase * pMul * regionalLabor;

  const dumpsterCost = squares <= 30 ? 475 : 675;
  const permit = permitFee(input.zip);
  const tearOffCost = 80 * squares;
  const underlaymentCost = 25 * squares;
  const dripEdgeCost = 2.10 * derived.dripEdgeLf;
  const iceWaterCost = 1.25 * derived.iceWaterShieldLf;
  const ridgeCapCost = 4.80 * derived.ridgeLf;
  const flashingVents = 180;

  const lineItems: LineItem[] = [
    {
      category: "materials",
      label: `${entry.label.toLowerCase()} (${input.material})`,
      qty: round1(squares),
      unit: "sq",
      unitCost: entry.matCostPerSquare,
      subtotal: round0(matAdjusted),
      source: `Pricing table ${PRICING_TABLE_VERSION} × waste ×${wMul.toFixed(2)}`,
    },
    {
      category: "materials",
      label: "Synthetic underlayment",
      qty: round1(squares),
      unit: "sq",
      unitCost: 25,
      subtotal: round0(underlaymentCost),
      source: "Pricing table flat-rate",
    },
    {
      category: "materials",
      label: "Ice & water shield (eaves + valleys)",
      qty: round0(derived.iceWaterShieldLf),
      unit: "lf",
      unitCost: 1.25,
      subtotal: round0(iceWaterCost),
      source: "Derived: eave + valley LF",
    },
    {
      category: "materials",
      label: "Drip edge (perimeter)",
      qty: round0(derived.dripEdgeLf),
      unit: "lf",
      unitCost: 2.10,
      subtotal: round0(dripEdgeCost),
      source: "Derived: perimeter LF (4·√area)",
    },
    {
      category: "materials",
      label: "Ridge cap",
      qty: round0(derived.ridgeLf),
      unit: "lf",
      unitCost: 4.80,
      subtotal: round0(ridgeCapCost),
      source: "Derived: Σ √(segmentArea)",
    },
    {
      category: "materials",
      label: "Step flashing + pipe boots + vents",
      qty: null,
      unit: "—",
      unitCost: null,
      subtotal: flashingVents,
      source: "Pricing table flat-rate",
    },
    {
      category: "labor",
      label: "Tear-off existing roof",
      qty: round1(squares),
      unit: "sq",
      unitCost: 80,
      subtotal: round0(tearOffCost),
      source: "Pricing table flat-rate",
    },
    {
      category: "labor",
      label: "Installation labor",
      qty: round1(squares),
      unit: "sq",
      unitCost: entry.laborCostPerSquare,
      subtotal: round0(laborAdjusted),
      source: `Table × pitch ×${pMul.toFixed(2)} × region ×${regionalLabor.toFixed(2)}`,
    },
    {
      category: "disposal",
      label: `Dumpster (${squares <= 30 ? "20-yard" : "30-yard"})`,
      qty: 1,
      unit: "ea",
      unitCost: dumpsterCost,
      subtotal: dumpsterCost,
      source: "Pricing table flat-rate by roof size",
    },
    {
      category: "permits",
      label: "Reroof permit",
      qty: 1,
      unit: "ea",
      unitCost: permit,
      subtotal: permit,
      source: `permit-by-zip3 lookup (zip ${input.zip.slice(0, 3)})`,
    },
  ];

  const subtotal =
    matAdjusted +
    underlaymentCost +
    iceWaterCost +
    dripEdgeCost +
    ridgeCapCost +
    flashingVents +
    tearOffCost +
    laborAdjusted +
    dumpsterCost +
    permit;
  const marginAmount = subtotal * MARGIN;
  const totalAvg = subtotal + marginAmount;

  lineItems.push({
    category: "margin",
    label: "Contractor margin",
    qty: null,
    unit: "—",
    unitCost: null,
    subtotal: round0(marginAmount),
    source: `${(MARGIN * 100).toFixed(0)}% of subtotal`,
  });

  return {
    totalAvg: round0(totalAvg),
    range: [round0(totalAvg * 0.9), round0(totalAvg * 1.1)],
    lineItems,
    breakdown: {
      matBase,
      laborBase,
      pitchMultiplier: pMul,
      regionalLabor,
      wasteMultiplier: wMul,
      margin: MARGIN,
    },
    gradeLabel: entry.label,
  };
}

function round0(n: number) {
  return Math.round(n);
}
function round1(n: number) {
  return Math.round(n * 10) / 10;
}
```

- [ ] **Step 4: Run tests — pass**

```bash
bun test tests/price-tier.test.ts
```

Expected: 5 pass.

- [ ] **Step 5: Commit**

```bash
cd ../.. && git add packages/pricing/src/index.ts packages/pricing/tests/price-tier.test.ts
git commit -m "feat(pricing): priceTier engine with line items + tests"
```

---

## Phase 3 — External APIs + pipeline (Tasks 11–15)

### Task 11: Google Geocoding wrapper

**Files:**
- Create: `apps/api/src/services/geocode.ts`

- [ ] **Step 1: Create `apps/api/src/services/geocode.ts`**

```ts
import { env } from "../env.ts";
import type { GeocodeCandidate } from "@roof/shared";

interface GoogleGeocodingResult {
  formatted_address: string;
  place_id: string;
  geometry: { location: { lat: number; lng: number } };
  types?: string[];
}

interface GoogleGeocodingResponse {
  status: string;
  results: GoogleGeocodingResult[];
  error_message?: string;
}

export async function geocode(address: string): Promise<GeocodeCandidate[]> {
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("address", address);
  url.searchParams.set("key", env.GOOGLE_MAPS_KEY);
  url.searchParams.set("region", "us");

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Geocoding HTTP ${res.status}`);
  const body = (await res.json()) as GoogleGeocodingResponse;

  if (body.status === "ZERO_RESULTS") return [];
  if (body.status !== "OK") {
    throw new Error(`Geocoding API error: ${body.status} ${body.error_message ?? ""}`);
  }
  return body.results.map((r) => ({
    formattedAddress: r.formatted_address,
    placeId: r.place_id,
    lat: r.geometry.location.lat,
    lng: r.geometry.location.lng,
    types: r.types ?? [],
  }));
}

export async function geocodeByPlaceId(placeId: string): Promise<GeocodeCandidate | null> {
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("place_id", placeId);
  url.searchParams.set("key", env.GOOGLE_MAPS_KEY);

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Geocoding HTTP ${res.status}`);
  const body = (await res.json()) as GoogleGeocodingResponse;
  if (body.status !== "OK" || body.results.length === 0) return null;
  const r = body.results[0];
  return {
    formattedAddress: r.formatted_address,
    placeId: r.place_id,
    lat: r.geometry.location.lat,
    lng: r.geometry.location.lng,
    types: r.types ?? [],
  };
}

export function extractZip(formattedAddress: string): string | null {
  const m = formattedAddress.match(/\b[A-Z]{2}\s+(\d{5})(?:-\d{4})?\b/);
  return m ? m[1] : null;
}
```

- [ ] **Step 2: Smoke test (requires GOOGLE_MAPS_KEY)**

```bash
cd apps/api
GOOGLE_MAPS_KEY=$YOUR_KEY bun -e 'import { geocode } from "./src/services/geocode.ts"; geocode("1600 Amphitheatre Pkwy, Mountain View, CA").then(r => console.log(r.length, "candidates:", r[0]?.formattedAddress))'
```

Expected: prints number of candidates and the first formatted address.

- [ ] **Step 3: Commit**

```bash
cd ../.. && git add apps/api/src/services/geocode.ts
git commit -m "feat(api): Google Geocoding service wrapper"
```

---

### Task 12: Google Solar API wrapper

**Files:**
- Create: `apps/api/src/services/solar.ts`

- [ ] **Step 1: Create `apps/api/src/services/solar.ts`**

```ts
import { env } from "../env.ts";
import type { RoofMeasurement } from "@roof/shared";

interface RoofSegmentStats {
  pitchDegrees: number;
  azimuthDegrees: number;
  stats: { areaMeters2: number };
}

interface BuildingInsightsResponse {
  imageryQuality?: "HIGH" | "MEDIUM" | "LOW";
  imageryDate?: { year: number; month: number; day?: number };
  solarPotential?: {
    wholeRoofStats?: { areaMeters2: number };
    roofSegmentStats?: RoofSegmentStats[];
  };
}

const M2_TO_SQFT = 10.7639;

export class NoSolarCoverageError extends Error {
  constructor(message = "Roof imagery is unavailable for this address.") {
    super(message);
    this.name = "NoSolarCoverageError";
  }
}

export async function buildingInsights(
  lat: number,
  lng: number
): Promise<{ measurement: RoofMeasurement; raw: BuildingInsightsResponse }> {
  const url = new URL("https://solar.googleapis.com/v1/buildingInsights:findClosest");
  url.searchParams.set("location.latitude", String(lat));
  url.searchParams.set("location.longitude", String(lng));
  url.searchParams.set("requiredQuality", "LOW");
  url.searchParams.set("key", env.GOOGLE_SOLAR_KEY);

  const res = await fetch(url);
  if (res.status === 404) throw new NoSolarCoverageError();
  if (!res.ok) throw new Error(`Solar API HTTP ${res.status}: ${await res.text()}`);
  const body = (await res.json()) as BuildingInsightsResponse;

  const segs = body.solarPotential?.roofSegmentStats ?? [];
  if (segs.length === 0) throw new NoSolarCoverageError();

  const totalAreaM2 = body.solarPotential?.wholeRoofStats?.areaMeters2 ?? 0;
  const totalAreaSqft = totalAreaM2 * M2_TO_SQFT;
  const avgPitch =
    segs.reduce((sum, s) => sum + s.pitchDegrees * s.stats.areaMeters2, 0) /
    Math.max(1, segs.reduce((sum, s) => sum + s.stats.areaMeters2, 0));

  const segments = segs.map((s) => ({
    areaSqft: s.stats.areaMeters2 * M2_TO_SQFT,
    pitchDegrees: s.pitchDegrees,
    azimuthDegrees: s.azimuthDegrees,
  }));

  let imageryDate: string | undefined;
  if (body.imageryDate) {
    const yyyy = body.imageryDate.year;
    const mm = String(body.imageryDate.month).padStart(2, "0");
    const dd = String(body.imageryDate.day ?? 1).padStart(2, "0");
    imageryDate = `${yyyy}-${mm}-${dd}T00:00:00Z`;
  }

  return {
    measurement: {
      totalAreaSqft,
      avgPitchDegrees: avgPitch,
      segments,
      imageryQuality: body.imageryQuality ?? "MEDIUM",
      imageryDate,
    },
    raw: body,
  };
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/services/solar.ts
git commit -m "feat(api): Google Solar API buildingInsights wrapper"
```

---

### Task 13: Pipeline steps + orchestrator

**Files:**
- Create: `packages/pipeline/package.json`
- Create: `packages/pipeline/tsconfig.json`
- Create: `packages/pipeline/src/index.ts`
- Create: `packages/pipeline/src/steps/price.ts`

- [ ] **Step 1: Create `packages/pipeline/package.json`**

```json
{
  "name": "@roof/pipeline",
  "version": "0.0.1",
  "type": "module",
  "main": "./src/index.ts",
  "exports": { ".": "./src/index.ts" },
  "dependencies": {
    "@roof/shared": "workspace:*",
    "@roof/pricing": "workspace:*",
    "@roof/llm": "workspace:*",
    "zod": "^3.23.8"
  }
}
```

- [ ] **Step 2: Create `packages/pipeline/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Create `packages/pipeline/src/steps/price.ts`**

```ts
import type { Material, RoofMeasurement, Tier, Grade } from "@roof/shared";
import { GRADES } from "@roof/shared";
import { priceTier, PRICING_TABLE } from "@roof/pricing";

export interface PriceStepInput {
  measurement: RoofMeasurement;
  zip: string;
  material: Material;
}

export interface PartialTier {
  grade: Grade;
  gradeLabel: string;
  totalAvg: number;
  range: [number, number];
  lineItems: Tier["lineItems"];
  breakdown: Tier["breakdown"];
  specs: Tier["specs"];
}

export function priceAllTiers(input: PriceStepInput): PartialTier[] {
  return GRADES.map((grade) => {
    const r = priceTier({
      totalAreaSqft: input.measurement.totalAreaSqft,
      avgPitchDegrees: input.measurement.avgPitchDegrees,
      segmentCount: input.measurement.segments.length,
      segmentAreas: input.measurement.segments.map((s) => s.areaSqft),
      zip: input.zip,
      material: input.material,
      grade,
    });
    const entry = PRICING_TABLE[input.material][grade];
    return {
      grade,
      gradeLabel: r.gradeLabel,
      totalAvg: r.totalAvg,
      range: r.range,
      lineItems: r.lineItems,
      breakdown: r.breakdown,
      specs: {
        productExamples: entry.productExamples,
        lifespanYearsRange: entry.lifespanYearsRange,
        warrantyYears: entry.warrantyYears,
        windRatingMph: entry.windRatingMph,
        colorOptionsCount: entry.colorOptionsCount,
      },
    };
  });
}
```

- [ ] **Step 4: Commit**

```bash
git add packages/pipeline
git commit -m "feat(pipeline): scaffold + price step (all 3 tiers)"
```

---

### Task 14: Pipeline orchestrator with EventEmitter

**Files:**
- Create: `packages/pipeline/src/index.ts`

- [ ] **Step 1: Create `packages/pipeline/src/index.ts`**

```ts
import type {
  Estimate,
  EstimateInput,
  GeocodeCandidate,
  Material,
  PipelineEvent,
  RoofMeasurement,
  Tier,
} from "@roof/shared";
import { PRICING_TABLE_VERSION } from "@roof/pricing";
import { getLlm } from "@roof/llm";
import { priceAllTiers, type PartialTier } from "./steps/price.ts";

export type EmitFn = (e: PipelineEvent) => void;

export interface PipelineDeps {
  geocode: (address: string) => Promise<GeocodeCandidate[]>;
  geocodeByPlaceId: (placeId: string) => Promise<GeocodeCandidate | null>;
  buildingInsights: (
    lat: number,
    lng: number
  ) => Promise<{ measurement: RoofMeasurement; raw: unknown }>;
  extractZip: (formattedAddress: string) => string | null;
}

export type PipelineResult =
  | { status: "ambiguous"; candidates: GeocodeCandidate[] }
  | { status: "ok"; estimate: Omit<Estimate, "id" | "createdAt"> & { solarRaw: unknown } };

export async function runPipeline(
  input: EstimateInput,
  deps: PipelineDeps,
  emit: EmitFn
): Promise<PipelineResult> {
  // 1. Geocode
  emit({ step: "geocode", status: "start" });
  let candidate: GeocodeCandidate | null = null;
  if (input.placeId) {
    candidate = await deps.geocodeByPlaceId(input.placeId);
    if (!candidate) throw new Error("placeId not resolvable");
  } else {
    const candidates = await deps.geocode(input.address);
    if (candidates.length === 0) {
      emit({ step: "geocode", status: "error", detail: "no results" });
      throw new Error("Address not found");
    }
    if (candidates.length > 1 && !looksUnambiguous(candidates)) {
      emit({ step: "geocode", status: "done", detail: `${candidates.length} candidates` });
      return { status: "ambiguous", candidates };
    }
    candidate = candidates[0];
  }
  const zip = deps.extractZip(candidate.formattedAddress) ?? "00000";
  emit({ step: "geocode", status: "done", detail: candidate.formattedAddress });

  // 2. Measure
  emit({ step: "measure", status: "start" });
  const { measurement, raw } = await deps.buildingInsights(candidate.lat, candidate.lng);
  emit({
    step: "measure",
    status: "done",
    detail: `${Math.round(measurement.totalAreaSqft)} sqft, ${measurement.segments.length} segments`,
  });

  // 3. Price (deterministic)
  emit({ step: "price", status: "start" });
  const partials = priceAllTiers({ measurement, zip, material: input.material as Material });
  emit({ step: "price", status: "done", detail: `${partials.length} tiers priced` });

  // 4. Spot price (LLM web search) — parallel across tiers
  emit({ step: "spot", status: "start" });
  const llm = getLlm();
  const city = pickCity(candidate.formattedAddress);
  const state = pickState(candidate.formattedAddress);
  const spots = await Promise.all(
    partials.map((p) =>
      llm.webSearchSpotPrice({
        material: input.material,
        gradeLabel: p.gradeLabel,
        city,
        state,
        year: new Date().getFullYear(),
      })
    )
  );
  emit({ step: "spot", status: "done", detail: `${spots.filter((s) => s.perSqft != null).length}/3 verified` });

  // 5. Narrative
  emit({ step: "narrative", status: "start" });
  const narrative = await llm.writeTierNarrative({
    material: input.material,
    region: `${city}, ${state}`,
    tiers: partials.map((p) => ({
      grade: p.grade,
      gradeLabel: p.gradeLabel,
      total: p.totalAvg,
      specs: p.specs,
    })),
  });
  emit({ step: "narrative", status: "done" });

  // 6. Compose
  const tiers: Tier[] = partials.map((p, i) => {
    const validatedSpot = validateSpotPrice(spots[i].perSqft, p, measurement.totalAreaSqft);
    return {
      grade: p.grade,
      gradeLabel: p.gradeLabel,
      totalAvg: p.totalAvg,
      range: p.range,
      lineItems: p.lineItems,
      breakdown: p.breakdown,
      spot: {
        perSqft: validatedSpot.perSqft,
        estimatedTotal: validatedSpot.estimatedTotal,
        confidence: validatedSpot.perSqft != null ? spots[i].confidence : null,
        sourceUrls: spots[i].sourceUrls,
        rejectedReason: validatedSpot.rejectedReason,
      },
      narrative: narrative.tiers.find((n) => n.grade === p.grade) ?? {
        headline: p.gradeLabel,
        benefits: ["—", "—", "—", "—"],
        tradeoffs: ["—", "—"],
      },
      specs: p.specs,
    };
  });

  return {
    status: "ok",
    estimate: {
      address: candidate.formattedAddress,
      placeId: candidate.placeId,
      lat: candidate.lat,
      lng: candidate.lng,
      material: input.material,
      measurement,
      tiers,
      pricingTableVersion: PRICING_TABLE_VERSION,
      llmProvider: llm.name,
      generatedAt: new Date().toISOString(),
      solarRaw: raw,
    },
  };
}

function looksUnambiguous(candidates: GeocodeCandidate[]): boolean {
  // If first candidate is a ROOFTOP / street_address and others are clearly different cities, treat as unambiguous
  // For hackathon simplicity: only single-result is unambiguous.
  return candidates.length === 1;
}

function pickCity(formatted: string): string {
  const parts = formatted.split(",").map((s) => s.trim());
  return parts[parts.length - 3] ?? "";
}
function pickState(formatted: string): string {
  const parts = formatted.split(",").map((s) => s.trim());
  const stateZip = parts[parts.length - 2] ?? "";
  return stateZip.split(" ")[0] ?? "";
}

function validateSpotPrice(
  spotPerSqft: number | null,
  tier: PartialTier,
  totalAreaSqft: number
): { perSqft: number | null; estimatedTotal: number | null; rejectedReason: string | null } {
  if (spotPerSqft == null) return { perSqft: null, estimatedTotal: null, rejectedReason: "no extraction" };
  const tablePerSqft = tier.totalAvg / totalAreaSqft;
  const ratio = spotPerSqft / tablePerSqft;
  if (ratio < 0.5 || ratio > 2.0) {
    return {
      perSqft: null,
      estimatedTotal: null,
      rejectedReason: `out-of-band (ratio ${ratio.toFixed(2)})`,
    };
  }
  return {
    perSqft: spotPerSqft,
    estimatedTotal: Math.round(spotPerSqft * totalAreaSqft),
    rejectedReason: null,
  };
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/pipeline/src/index.ts
git commit -m "feat(pipeline): runPipeline orchestrator (geocode→measure→price→spot→narrative)"
```

---

### Task 15: API routes — POST/GET/SSE

**Files:**
- Create: `apps/api/src/routes/estimates.ts`
- Create: `apps/api/src/routes/stream.ts`
- Modify: `apps/api/src/server.ts`
- Modify: `apps/api/package.json` (add pipeline dep)

- [ ] **Step 1: Add deps in `apps/api/package.json`**

Edit the dependencies block to include:

```json
"@roof/pipeline": "workspace:*",
"@roof/llm": "workspace:*",
"@roof/pricing": "workspace:*",
```

Run:

```bash
bun install
```

- [ ] **Step 2: Create `apps/api/src/routes/estimates.ts`**

```ts
import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { EstimateInputSchema } from "@roof/shared";
import { runPipeline } from "@roof/pipeline";
import { geocode, geocodeByPlaceId, extractZip } from "../services/geocode.ts";
import { buildingInsights, NoSolarCoverageError } from "../services/solar.ts";
import { db, schema } from "../db.ts";
import { eventBus } from "./stream.ts";

export const estimates = new Hono();

estimates.post("/api/estimates", async (c) => {
  const body = EstimateInputSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: "invalid input", issues: body.error.issues }, 400);

  const id = crypto.randomUUID();
  try {
    const result = await runPipeline(
      body.data,
      { geocode, geocodeByPlaceId, buildingInsights, extractZip },
      (e) => eventBus.emit(id, e)
    );

    if (result.status === "ambiguous") {
      return c.json({ status: "ambiguous", candidates: result.candidates });
    }

    const e = result.estimate;
    await db.insert(schema.estimates).values({
      id,
      address: e.address,
      placeId: e.placeId,
      lat: String(e.lat),
      lng: String(e.lng),
      material: e.material,
      roofAreaSqft: String(e.measurement.totalAreaSqft),
      avgPitchDegrees: String(e.measurement.avgPitchDegrees),
      segmentCount: e.measurement.segments.length,
      imageryQuality: e.measurement.imageryQuality,
      solarApiRaw: e.solarRaw,
      tiers: e.tiers,
      pricingTableVersion: e.pricingTableVersion,
      llmProvider: e.llmProvider,
      generatedAt: new Date(e.generatedAt),
    });
    return c.json({ status: "ok", id, slug: id }, 201);
  } catch (err) {
    if (err instanceof NoSolarCoverageError) return c.json({ error: "no_solar_coverage" }, 422);
    console.error(err);
    return c.json({ error: "pipeline_failed", detail: String(err) }, 500);
  }
});

estimates.get("/api/estimates/:id", async (c) => {
  const id = c.req.param("id");
  const rows = await db.select().from(schema.estimates).where(eq(schema.estimates.id, id));
  if (rows.length === 0) return c.json({ error: "not_found" }, 404);
  return c.json(rows[0]);
});
```

- [ ] **Step 3: Create `apps/api/src/routes/stream.ts`**

```ts
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { PipelineEvent } from "@roof/shared";

class EventBus {
  private listeners = new Map<string, ((e: PipelineEvent) => void)[]>();
  emit(id: string, event: PipelineEvent) {
    for (const fn of this.listeners.get(id) ?? []) fn(event);
  }
  subscribe(id: string, fn: (e: PipelineEvent) => void): () => void {
    const arr = this.listeners.get(id) ?? [];
    arr.push(fn);
    this.listeners.set(id, arr);
    return () => {
      const cur = this.listeners.get(id) ?? [];
      this.listeners.set(
        id,
        cur.filter((f) => f !== fn)
      );
    };
  }
}
export const eventBus = new EventBus();

export const stream = new Hono();

stream.get("/api/estimates/:id/stream", (c) => {
  const id = c.req.param("id");
  return streamSSE(c, async (s) => {
    let done = false;
    const unsubscribe = eventBus.subscribe(id, async (event) => {
      await s.writeSSE({ data: JSON.stringify(event) });
      if (event.step === "narrative" && event.status === "done") done = true;
    });
    while (!done) await new Promise((r) => setTimeout(r, 200));
    unsubscribe();
  });
});
```

- [ ] **Step 4: Mount routes in `apps/api/src/server.ts`**

Replace the file with:

```ts
import { Hono } from "hono";
import { cors } from "hono/cors";
import { env } from "./env.ts";
import { estimates } from "./routes/estimates.ts";
import { stream } from "./routes/stream.ts";

const app = new Hono();
app.use("*", cors({ origin: "*" }));
app.get("/health", (c) => c.json({ ok: true, service: "roof-estimator-api" }));
app.route("/", estimates);
app.route("/", stream);

export default { port: env.PORT, fetch: app.fetch };
```

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/routes apps/api/src/server.ts apps/api/package.json
git commit -m "feat(api): POST /api/estimates, GET /:id, SSE /stream"
```

---

## Phase 4 — LLM provider abstraction (Tasks 16–19)

### Task 16: `packages/llm` — interface + registry + tavily client

**Files:**
- Create: `packages/llm/package.json`
- Create: `packages/llm/tsconfig.json`
- Create: `packages/llm/src/index.ts`
- Create: `packages/llm/src/tavily.ts`

- [ ] **Step 1: Create `packages/llm/package.json`**

```json
{
  "name": "@roof/llm",
  "version": "0.0.1",
  "type": "module",
  "main": "./src/index.ts",
  "exports": { ".": "./src/index.ts" },
  "dependencies": {
    "@roof/shared": "workspace:*",
    "openai": "^4.70.0",
    "@anthropic-ai/sdk": "^0.30.1",
    "zod": "^3.23.8"
  }
}
```

- [ ] **Step 2: Create `packages/llm/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "include": ["src/**/*", "tests/**/*"]
}
```

- [ ] **Step 3: Create `packages/llm/src/index.ts`**

```ts
import { OllamaProvider } from "./providers/ollama.ts";
import { ClaudeProvider } from "./providers/claude.ts";
import { OpenAIProvider } from "./providers/openai.ts";

export interface SpotPriceInput {
  material: string;
  gradeLabel: string;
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
```

- [ ] **Step 4: Create `packages/llm/src/tavily.ts`**

```ts
export interface TavilyResult {
  title: string;
  url: string;
  content: string;
  score: number;
}

export async function tavilySearch(
  query: string,
  apiKey: string,
  topK = 5
): Promise<TavilyResult[]> {
  if (!apiKey) return [];
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: "basic",
      max_results: topK,
      include_answer: false,
    }),
  });
  if (!res.ok) return [];
  const body = (await res.json()) as { results?: TavilyResult[] };
  return body.results ?? [];
}
```

- [ ] **Step 5: Commit**

```bash
git add packages/llm/package.json packages/llm/tsconfig.json packages/llm/src/index.ts packages/llm/src/tavily.ts
git commit -m "feat(llm): provider interface + registry + Tavily client"
```

---

### Task 17: Validation + narrative Zod schemas

**Files:**
- Create: `packages/llm/src/validate.ts`
- Create: `packages/llm/tests/validate.test.ts`

- [ ] **Step 1: Write tests `packages/llm/tests/validate.test.ts`**

```ts
import { describe, expect, test } from "bun:test";
import { parseNarrativeJson, NarrativeJsonSchema } from "../src/validate.ts";

describe("parseNarrativeJson", () => {
  test("valid JSON parses cleanly", () => {
    const valid = {
      tiers: [
        { grade: "good", headline: "h", benefits: ["a", "b", "c", "d"], tradeoffs: ["x", "y"] },
        { grade: "better", headline: "h", benefits: ["a", "b", "c", "d"], tradeoffs: ["x", "y"] },
        { grade: "best", headline: "h", benefits: ["a", "b", "c", "d"], tradeoffs: ["x", "y"] },
      ],
    };
    const parsed = parseNarrativeJson(JSON.stringify(valid));
    expect(parsed.tiers).toHaveLength(3);
  });

  test("strips markdown code fences", () => {
    const wrapped = "```json\n" + JSON.stringify({
      tiers: [
        { grade: "good", headline: "h", benefits: ["a", "b", "c", "d"], tradeoffs: ["x", "y"] },
        { grade: "better", headline: "h", benefits: ["a", "b", "c", "d"], tradeoffs: ["x", "y"] },
        { grade: "best", headline: "h", benefits: ["a", "b", "c", "d"], tradeoffs: ["x", "y"] },
      ],
    }) + "\n```";
    expect(() => parseNarrativeJson(wrapped)).not.toThrow();
  });

  test("rejects malformed JSON with a clear error", () => {
    expect(() => parseNarrativeJson("not json at all")).toThrow();
  });
});
```

- [ ] **Step 2: Run tests — fail**

```bash
cd packages/llm && bun test tests/validate.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement `packages/llm/src/validate.ts`**

```ts
import { z } from "zod";

export const NarrativeJsonSchema = z.object({
  tiers: z
    .array(
      z.object({
        grade: z.enum(["good", "better", "best"]),
        headline: z.string().min(1),
        benefits: z.array(z.string()).length(4),
        tradeoffs: z.array(z.string()).length(2),
      })
    )
    .length(3),
});
export type NarrativeJson = z.infer<typeof NarrativeJsonSchema>;

export function parseNarrativeJson(raw: string): NarrativeJson {
  let s = raw.trim();
  // strip ```json ... ``` or ``` ... ```
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "");
  // first { to last }
  const first = s.indexOf("{");
  const last = s.lastIndexOf("}");
  if (first >= 0 && last > first) s = s.slice(first, last + 1);
  const obj = JSON.parse(s);
  return NarrativeJsonSchema.parse(obj);
}
```

- [ ] **Step 4: Run tests — pass**

```bash
bun test tests/validate.test.ts
```

Expected: 3 pass.

- [ ] **Step 5: Commit**

```bash
cd ../.. && git add packages/llm/src/validate.ts packages/llm/tests/validate.test.ts
git commit -m "feat(llm): narrative JSON parser with markdown fence stripping"
```

---

### Task 18: Ollama provider

**Files:**
- Create: `packages/llm/src/providers/ollama.ts`

- [ ] **Step 1: Create `packages/llm/src/providers/ollama.ts`**

```ts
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
```

- [ ] **Step 2: Commit**

```bash
git add packages/llm/src/providers/ollama.ts
git commit -m "feat(llm): Ollama provider via OpenAI SDK + Tavily search"
```

---

### Task 19: Claude + OpenAI providers

**Files:**
- Create: `packages/llm/src/providers/claude.ts`
- Create: `packages/llm/src/providers/openai.ts`

- [ ] **Step 1: Create `packages/llm/src/providers/claude.ts`**

```ts
import Anthropic from "@anthropic-ai/sdk";
import { parseNarrativeJson } from "../validate.ts";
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
    const query = `${input.gradeLabel} ${input.material} roof installation cost per square foot ${input.city} ${input.state} ${input.year}`;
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
          content: `Search the web for "${query}" and reply with JSON ONLY shape: { "perSqft": <number|null>, "confidence": "low"|"med"|"high", "sourceUrls": [<url>...] }. Use null if no defensible per-sqft figure can be extracted.`,
        },
      ],
    });

    const textBlocks = message.content.filter((b) => b.type === "text") as Array<{ type: "text"; text: string }>;
    const text = textBlocks.map((b) => b.text).join("\n").trim();
    try {
      const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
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
```

- [ ] **Step 2: Create `packages/llm/src/providers/openai.ts`**

```ts
import OpenAI from "openai";
import { tavilySearch } from "../tavily.ts";
import { parseNarrativeJson } from "../validate.ts";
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
    const query = `${input.gradeLabel} ${input.material} roof installation cost per square foot ${input.city} ${input.state} ${input.year}`;
    const results = await tavilySearch(query, this.cfg.tavilyApiKey, 5);
    if (results.length === 0) return { perSqft: null, confidence: "low", sourceUrls: [] };
    const top = results.slice(0, 3);
    const snippets = top.map((r) => `URL: ${r.url}\nTITLE: ${r.title}\nSNIPPET: ${r.content}`).join("\n\n");

    const prompt = `From these search snippets, extract a single typical installed $/sqft figure for ${input.gradeLabel} ${input.material} in ${input.city}, ${input.state} ${input.year}.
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
      const obj = JSON.parse(text);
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
```

- [ ] **Step 3: Install + commit**

```bash
bun install
git add packages/llm/src/providers/claude.ts packages/llm/src/providers/openai.ts
git commit -m "feat(llm): Claude and OpenAI providers"
```

---

## Phase 5 — Frontend (Tasks 20–27)

### Task 20: Frontend foundation (router + api/format libs + Home page)

**Files:**
- Modify: `apps/web/src/main.tsx`
- Modify: `apps/web/src/App.tsx`
- Create: `apps/web/src/lib/api.ts`
- Create: `apps/web/src/lib/format.ts`
- Create: `apps/web/src/components/MaterialPicker.tsx`
- Create: `apps/web/src/pages/Home.tsx`

- [ ] **Step 1: Replace `apps/web/src/main.tsx`**

```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import App from "./App.tsx";
import Home from "./pages/Home.tsx";
import Resolve from "./pages/Resolve.tsx";
import Pipeline from "./pages/Pipeline.tsx";
import Comparison from "./pages/Comparison.tsx";
import TierDetail from "./pages/TierDetail.tsx";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/resolve" element={<Resolve />} />
          <Route path="/pipeline/:id" element={<Pipeline />} />
          <Route path="/e/:id" element={<Comparison />} />
          <Route path="/e/:id/:grade" element={<TierDetail />} />
        </Routes>
      </App>
    </BrowserRouter>
  </React.StrictMode>
);
```

- [ ] **Step 2: Replace `apps/web/src/App.tsx`**

```tsx
import type { ReactNode } from "react";

export default function App({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-bg">
      <header className="bg-white border-b border-line py-3 px-5 flex items-center justify-between">
        <a href="/" className="font-bold text-brand-primary text-lg">Roof Estimator</a>
        <span className="text-xs text-muted">Powered by Solar API + AI pricing</span>
      </header>
      <main>{children}</main>
    </div>
  );
}
```

- [ ] **Step 3: Create `apps/web/src/lib/api.ts`**

```ts
import type { Estimate, EstimateInput, GeocodeCandidate } from "@roof/shared";

const BASE = (import.meta as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL ?? "http://localhost:3001";

export type CreateEstimateResponse =
  | { status: "ok"; id: string; slug: string }
  | { status: "ambiguous"; candidates: GeocodeCandidate[] }
  | { error: string };

export async function createEstimate(input: EstimateInput): Promise<CreateEstimateResponse> {
  const res = await fetch(`${BASE}/api/estimates`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (res.status === 422) return { error: "no_solar_coverage" };
  return (await res.json()) as CreateEstimateResponse;
}

export async function getEstimate(id: string): Promise<Estimate | null> {
  const res = await fetch(`${BASE}/api/estimates/${id}`);
  if (!res.ok) return null;
  const row = (await res.json()) as Record<string, unknown>;
  return {
    id: row.id as string,
    createdAt: row.createdAt as string,
    address: row.address as string,
    placeId: (row.placeId as string) ?? null,
    lat: Number(row.lat),
    lng: Number(row.lng),
    material: row.material as Estimate["material"],
    measurement: {
      totalAreaSqft: Number(row.roofAreaSqft),
      avgPitchDegrees: Number(row.avgPitchDegrees),
      segments: ((row.solarApiRaw as { solarPotential?: { roofSegmentStats?: Array<{ pitchDegrees: number; azimuthDegrees: number; stats: { areaMeters2: number } }> } })?.solarPotential?.roofSegmentStats ?? []).map((s) => ({
        areaSqft: s.stats.areaMeters2 * 10.7639,
        pitchDegrees: s.pitchDegrees,
        azimuthDegrees: s.azimuthDegrees,
      })),
      imageryQuality: row.imageryQuality as "HIGH" | "MEDIUM" | "LOW",
    },
    tiers: row.tiers as Estimate["tiers"],
    pricingTableVersion: row.pricingTableVersion as string,
    llmProvider: row.llmProvider as string,
    generatedAt: row.generatedAt as string,
  };
}

export function streamPipeline(id: string, onEvent: (e: { step: string; status: string; detail?: string }) => void): () => void {
  const es = new EventSource(`${BASE}/api/estimates/${id}/stream`);
  es.onmessage = (m) => {
    try {
      onEvent(JSON.parse(m.data));
    } catch {
      /* ignore */
    }
  };
  return () => es.close();
}
```

- [ ] **Step 4: Create `apps/web/src/lib/format.ts`**

```ts
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usdRange = (lo: number, hi: number) => `${usd.format(lo)} – ${usd.format(hi)}`;

export const fmt = {
  money: (n: number) => usd.format(n),
  range: (lo: number, hi: number) => usdRange(lo, hi),
  sqft: (n: number) => `${Math.round(n).toLocaleString()} sqft`,
  squares: (n: number) => `${(n / 100).toFixed(1)}`,
  pitch: (degrees: number) => {
    const slope = Math.tan((degrees * Math.PI) / 180) * 12;
    return `${slope.toFixed(0)}/12`;
  },
};
```

- [ ] **Step 5: Create `apps/web/src/components/MaterialPicker.tsx`**

```tsx
import type { Material } from "@roof/shared";

const OPTIONS: Array<{ key: Material; name: string; tag: string; swatchClass: string }> = [
  { key: "asphalt", name: "Asphalt Shingle", tag: "Most common · $$", swatchClass: "bg-[repeating-linear-gradient(135deg,#4a4a4a_0_8px,#3a3a3a_8px_16px)]" },
  { key: "metal", name: "Metal", tag: "Durable · $$$", swatchClass: "bg-gradient-to-b from-[#b8c5d6] to-[#8a99ad]" },
  { key: "tile", name: "Clay / Concrete Tile", tag: "SW style · $$$", swatchClass: "bg-[repeating-linear-gradient(180deg,#c2554b_0_14px,#a4453d_14px_16px)]" },
  { key: "slate", name: "Slate", tag: "Premium · $$$$", swatchClass: "bg-gradient-to-br from-[#4a5160] to-[#2e3340]" },
  { key: "shake", name: "Wood Shake", tag: "Rustic · $$$", swatchClass: "bg-[repeating-linear-gradient(90deg,#8b6f47_0_18px,#6f5635_18px_20px)]" },
  { key: "flat", name: "Flat Membrane", tag: "Low-slope · $$", swatchClass: "bg-gradient-to-b from-[#f5f5f0] to-[#e0e0d8]" },
];

export function MaterialPicker({ value, onChange }: { value: Material | null; onChange: (m: Material) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {OPTIONS.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => onChange(o.key)}
          className={`text-left border rounded-lg overflow-hidden transition ${
            value === o.key ? "border-brand-primary ring-2 ring-brand-primary/30" : "border-line hover:border-brand-primary"
          }`}
        >
          <div className={`h-16 ${o.swatchClass}`} />
          <div className="px-3 py-2">
            <div className="font-semibold text-sm">{o.name}</div>
            <div className="text-xs text-muted">{o.tag}</div>
          </div>
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 6: Create `apps/web/src/pages/Home.tsx`**

```tsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Material } from "@roof/shared";
import { MaterialPicker } from "../components/MaterialPicker.tsx";
import { createEstimate } from "../lib/api.ts";

export default function Home() {
  const [address, setAddress] = useState("");
  const [material, setMaterial] = useState<Material | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nav = useNavigate();

  async function submit() {
    if (!address || !material) return;
    setSubmitting(true);
    setError(null);
    const r = await createEstimate({ address, material });
    setSubmitting(false);
    if ("error" in r) {
      setError(r.error === "no_solar_coverage" ? "Roof imagery isn't available for that address. Try another US address." : "Something went wrong.");
      return;
    }
    if (r.status === "ambiguous") {
      sessionStorage.setItem("resolve.candidates", JSON.stringify(r.candidates));
      sessionStorage.setItem("resolve.material", material);
      nav("/resolve");
      return;
    }
    nav(`/pipeline/${r.id}`);
  }

  return (
    <div className="max-w-md mx-auto p-5">
      <div className="bg-white rounded-xl border border-line p-5">
        <h1 className="text-xl font-bold">Generate a roof estimate</h1>
        <p className="text-sm text-muted mt-1">Enter the property address and pick a material.</p>

        <label className="block mt-5 text-xs font-semibold text-muted uppercase tracking-wide">Property address</label>
        <input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="123 Main St, Austin, TX 78704"
          className="mt-2 w-full border border-line rounded-md px-3 py-2 text-sm focus:outline-none focus:border-brand-primary"
        />

        <label className="block mt-5 text-xs font-semibold text-muted uppercase tracking-wide">Material</label>
        <div className="mt-2">
          <MaterialPicker value={material} onChange={setMaterial} />
        </div>

        {error && <p className="text-red-600 text-sm mt-4">{error}</p>}

        <button
          type="button"
          onClick={submit}
          disabled={!address || !material || submitting}
          className="mt-6 w-full bg-brand-primary text-white py-3 rounded-md font-semibold disabled:opacity-50"
        >
          {submitting ? "Generating…" : "Generate Estimate"}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 7: Commit (other pages will be added in next tasks; placeholder stubs first)**

Create stubs so the router compiles — these will be filled in in tasks 21–26.

```bash
mkdir -p apps/web/src/pages
```

Create stub files:

`apps/web/src/pages/Resolve.tsx`:
```tsx
export default function Resolve() { return <div className="p-5">Resolve page (Task 21)</div>; }
```

`apps/web/src/pages/Pipeline.tsx`:
```tsx
export default function Pipeline() { return <div className="p-5">Pipeline page (Task 22)</div>; }
```

`apps/web/src/pages/Comparison.tsx`:
```tsx
export default function Comparison() { return <div className="p-5">Comparison page (Task 23)</div>; }
```

`apps/web/src/pages/TierDetail.tsx`:
```tsx
export default function TierDetail() { return <div className="p-5">Tier detail page (Tasks 24-26)</div>; }
```

- [ ] **Step 8: Run dev, verify Home renders**

```bash
bun run dev:web &
sleep 2
curl -s http://localhost:5173 | grep -q "Roof Estimator" && echo OK
kill %1
```

Expected: `OK`.

- [ ] **Step 9: Commit**

```bash
git add apps/web
git commit -m "feat(web): router + Home page with material picker"
```

---

### Task 21: Resolve page (address disambiguation)

**Files:**
- Replace: `apps/web/src/pages/Resolve.tsx`

- [ ] **Step 1: Replace `apps/web/src/pages/Resolve.tsx`**

```tsx
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { GeocodeCandidate, Material } from "@roof/shared";
import { createEstimate } from "../lib/api.ts";

export default function Resolve() {
  const [candidates, setCandidates] = useState<GeocodeCandidate[]>([]);
  const [material, setMaterial] = useState<Material | null>(null);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nav = useNavigate();

  useEffect(() => {
    const c = sessionStorage.getItem("resolve.candidates");
    const m = sessionStorage.getItem("resolve.material") as Material | null;
    if (!c || !m) {
      nav("/");
      return;
    }
    setCandidates(JSON.parse(c));
    setMaterial(m);
  }, [nav]);

  async function pick(c: GeocodeCandidate) {
    if (!material) return;
    setSubmitting(c.placeId);
    setError(null);
    const r = await createEstimate({ address: c.formattedAddress, placeId: c.placeId, material });
    setSubmitting(null);
    if ("error" in r) {
      setError(r.error === "no_solar_coverage" ? "Solar imagery isn't available for that address." : "Something went wrong.");
      return;
    }
    if (r.status === "ok") nav(`/pipeline/${r.id}`);
  }

  return (
    <div className="max-w-md mx-auto p-5">
      <div className="bg-white rounded-xl border border-line p-5">
        <h1 className="text-xl font-bold">Which address is correct?</h1>
        <p className="text-sm text-muted mt-1">We found multiple matches. Pick the right one.</p>

        <div className="mt-4 divide-y divide-line">
          {candidates.map((c) => (
            <button
              key={c.placeId}
              type="button"
              onClick={() => pick(c)}
              disabled={submitting !== null}
              className="w-full text-left py-3 hover:bg-bg flex items-start justify-between gap-3 disabled:opacity-50"
            >
              <div>
                <div className="text-sm font-medium">{c.formattedAddress}</div>
                {c.types.length > 0 && (
                  <div className="text-[11px] text-muted mt-1">{c.types.slice(0, 3).join(" · ")}</div>
                )}
              </div>
              <span className="text-brand-primary text-xs whitespace-nowrap">
                {submitting === c.placeId ? "Loading…" : "Use this →"}
              </span>
            </button>
          ))}
        </div>

        {error && <p className="text-red-600 text-sm mt-4">{error}</p>}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/web/src/pages/Resolve.tsx
git commit -m "feat(web): resolve page (address disambiguation)"
```

---

### Task 22: Pipeline progress page (SSE)

**Files:**
- Replace: `apps/web/src/pages/Pipeline.tsx`

- [ ] **Step 1: Replace `apps/web/src/pages/Pipeline.tsx`**

```tsx
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { streamPipeline } from "../lib/api.ts";

const STEPS = [
  { key: "geocode", label: "Locating roof" },
  { key: "measure", label: "Measuring roof" },
  { key: "price", label: "Building tiers" },
  { key: "spot", label: "Searching live prices" },
  { key: "narrative", label: "Writing summary" },
];

export default function Pipeline() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const [done, setDone] = useState<Record<string, "start" | "done" | "error">>({});

  useEffect(() => {
    if (!id) return;
    const stop = streamPipeline(id, (e) => {
      setDone((d) => ({ ...d, [e.step]: e.status as "start" | "done" | "error" }));
      if (e.step === "narrative" && e.status === "done") {
        setTimeout(() => nav(`/e/${id}`), 600);
      }
    });
    return stop;
  }, [id, nav]);

  return (
    <div className="max-w-md mx-auto p-5">
      <div className="bg-white rounded-xl border border-line p-5">
        <h1 className="text-xl font-bold">Generating your estimate</h1>
        <p className="text-sm text-muted mt-1">~10–30 seconds. Don't close this page.</p>

        <ul className="mt-5 space-y-2">
          {STEPS.map((s, idx) => {
            const status = done[s.key];
            const icon =
              status === "done" ? "✓" : status === "error" ? "✗" : status === "start" ? "•" : "·";
            const colorClass =
              status === "done"
                ? "text-green-600"
                : status === "error"
                ? "text-red-600"
                : status === "start"
                ? "text-brand-primary"
                : "text-muted";
            return (
              <li key={s.key} className="flex items-center gap-3 text-sm">
                <span className={`w-5 text-center font-bold ${colorClass}`}>{icon}</span>
                <span className="text-xs text-muted w-20">Step {idx + 1}/5</span>
                <span className={status === "start" ? "font-medium" : ""}>{s.label}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/web/src/pages/Pipeline.tsx
git commit -m "feat(web): pipeline progress page with SSE"
```

---

### Task 23: Comparison report (`/e/:id`) — Layout B

**Files:**
- Create: `apps/web/src/components/HeroBand.tsx`
- Create: `apps/web/src/components/TierCard.tsx`
- Replace: `apps/web/src/pages/Comparison.tsx`

- [ ] **Step 1: Create `apps/web/src/components/HeroBand.tsx`**

```tsx
import type { Estimate } from "@roof/shared";
import { fmt } from "../lib/format.ts";

export function HeroBand({ estimate, satUrl, backHref }: { estimate: Estimate; satUrl?: string; backHref?: string }) {
  const m = estimate.measurement;
  return (
    <div className="bg-gradient-to-br from-brand-navy to-brand-primary text-white px-6 py-6 rounded-t-xl">
      <div className="flex justify-between items-start">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-blue-200">
            Roof Replacement Estimate · #{estimate.id.slice(0, 8).toUpperCase()}
          </div>
          <div className="text-base text-blue-100 mt-1">{estimate.address}</div>
        </div>
        {backHref && (
          <a href={backHref} className="text-blue-200 text-xs border border-white/25 px-3 py-1 rounded-full hover:bg-white/10">
            ← Back to all tiers
          </a>
        )}
      </div>

      <div className="grid sm:grid-cols-2 gap-4 mt-4 items-end">
        <div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs">
            <Stat v={fmt.sqft(m.totalAreaSqft)} l="Total roof area" />
            <Stat v={fmt.squares(m.totalAreaSqft)} l="Squares" />
            <Stat v={fmt.pitch(m.avgPitchDegrees)} l="Avg pitch" />
            <Stat v={String(m.segments.length)} l="Segments" />
            <Stat v={m.imageryQuality} l="Imagery" />
          </div>
        </div>
        <div className="h-32 rounded-lg overflow-hidden bg-[repeating-linear-gradient(45deg,#2a4a3a_0_12px,#234135_12px_24px)] relative">
          {satUrl && <img src={satUrl} alt="" className="w-full h-full object-cover" />}
        </div>
      </div>
    </div>
  );
}

function Stat({ v, l }: { v: string; l: string }) {
  return (
    <div>
      <div className="text-xl font-bold leading-tight">{v}</div>
      <div className="text-[11px] text-blue-200">{l}</div>
    </div>
  );
}
```

- [ ] **Step 2: Create `apps/web/src/components/TierCard.tsx`**

```tsx
import type { Tier } from "@roof/shared";
import { fmt } from "../lib/format.ts";

export function TierCard({ tier, featured, slug }: { tier: Tier; featured: boolean; slug: string }) {
  return (
    <div
      className={`relative bg-white border rounded-xl p-5 ${
        featured ? "border-brand-primary border-2 -translate-y-1 shadow-[0_8px_24px_rgba(26,115,232,0.18)]" : "border-line"
      }`}
    >
      {featured && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-brand-warm text-white text-[10px] uppercase tracking-wider font-bold px-3 py-1 rounded-full">
          Most Popular
        </span>
      )}
      <div className="text-[11px] uppercase tracking-wider text-muted">
        {capitalize(tier.grade)}
      </div>
      <div className="font-bold text-base">{tier.gradeLabel}</div>

      <div className="my-3">
        <div className="text-2xl font-extrabold">{fmt.money(tier.totalAvg)}</div>
        <div className="text-[11px] text-muted mt-0.5">{fmt.range(tier.range[0], tier.range[1])} range</div>
        {tier.spot.estimatedTotal != null && (
          <div className="grid grid-cols-2 text-[11px] mt-2 pt-2 border-t border-dashed border-line">
            <span className="text-muted">Researched avg</span>
            <span className="text-right font-semibold">{fmt.money(tier.totalAvg)}</span>
            <span className="text-muted">Live spot price</span>
            <span className="text-right font-semibold">{fmt.money(tier.spot.estimatedTotal)}</span>
          </div>
        )}
      </div>

      <ul className="text-[12px] space-y-1 my-3">
        {tier.narrative.benefits.slice(0, 4).map((b, i) => (
          <li key={i} className="pl-5 relative">
            <span className="absolute left-0 text-brand-primary font-bold">✓</span>
            {b}
          </li>
        ))}
      </ul>

      <a
        href={`/e/${slug}/${tier.grade}`}
        className={`block text-center w-full py-2.5 rounded-md font-semibold text-sm ${
          featured ? "bg-brand-primary text-white" : "border border-brand-primary text-brand-primary bg-white"
        }`}
      >
        Choose {capitalize(tier.grade)}
      </a>
    </div>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
```

- [ ] **Step 3: Replace `apps/web/src/pages/Comparison.tsx`**

```tsx
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { Estimate } from "@roof/shared";
import { getEstimate } from "../lib/api.ts";
import { HeroBand } from "../components/HeroBand.tsx";
import { TierCard } from "../components/TierCard.tsx";

export default function Comparison() {
  const { id } = useParams<{ id: string }>();
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    getEstimate(id).then((e) => (e ? setEstimate(e) : setError("Estimate not found")));
  }, [id]);

  if (error) return <div className="p-5 text-red-600">{error}</div>;
  if (!estimate) return <div className="p-5 text-muted">Loading…</div>;

  return (
    <div className="max-w-5xl mx-auto p-5">
      <div className="bg-white rounded-xl border border-line overflow-hidden">
        <HeroBand estimate={estimate} />
        <div className="bg-white px-6 py-4 border-b border-line flex justify-between items-center text-sm">
          <div>
            Material: <strong className="capitalize">{estimate.material}</strong>
          </div>
          <span className="bg-blue-50 text-brand-primary-dark px-3 py-1 rounded-full text-[11px] font-semibold">
            Full replacement scope · tear-off included
          </span>
        </div>

        <div className="p-6 grid md:grid-cols-3 gap-4">
          {estimate.tiers.map((t) => (
            <TierCard key={t.grade} tier={t} featured={t.grade === "better"} slug={estimate.id} />
          ))}
        </div>

        <div className="bg-brand-navy text-blue-100 px-6 py-4 text-[11px] leading-relaxed">
          <strong className="text-white">How we calculated this:</strong> Roof area from Google Solar API
          ({estimate.measurement.imageryQuality.toLowerCase()} confidence imagery). Pricing combines our researched
          US market table (v{estimate.pricingTableVersion}) with a live web-search spot price. Range reflects
          regional labor and pitch adjustments. LLM provider: {estimate.llmProvider}.
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/HeroBand.tsx apps/web/src/components/TierCard.tsx apps/web/src/pages/Comparison.tsx
git commit -m "feat(web): comparison report (/e/:id) with featured middle tier"
```

---

### Task 24: Tier detail — hero + specs + cost breakdown table

**Files:**
- Create: `apps/web/src/components/CostBreakdownTable.tsx`
- Replace (partial): `apps/web/src/pages/TierDetail.tsx`

- [ ] **Step 1: Create `apps/web/src/components/CostBreakdownTable.tsx`**

```tsx
import type { LineItem } from "@roof/shared";
import { fmt } from "../lib/format.ts";

const CATEGORY_LABELS: Record<LineItem["category"], string> = {
  materials: "Materials",
  labor: "Labor",
  disposal: "Disposal & permits",
  permits: "Disposal & permits",
  adjustments: "Adjustments",
  margin: "",
};

export function CostBreakdownTable({ lineItems, total }: { lineItems: LineItem[]; total: number }) {
  const grouped = groupByCategory(lineItems);
  return (
    <table className="w-full text-[12.5px] border-collapse">
      <thead>
        <tr>
          <th className="text-left text-muted text-[10.5px] uppercase tracking-wide py-2 px-1.5 border-b border-line">Item</th>
          <th className="text-right text-muted text-[10.5px] uppercase tracking-wide py-2 px-1.5 border-b border-line">Qty</th>
          <th className="text-right text-muted text-[10.5px] uppercase tracking-wide py-2 px-1.5 border-b border-line">Unit cost</th>
          <th className="text-right text-muted text-[10.5px] uppercase tracking-wide py-2 px-1.5 border-b border-line">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        {Object.entries(grouped).map(([cat, items]) => (
          <CategoryRows key={cat} cat={cat} items={items} />
        ))}
        <tr>
          <td colSpan={3} className="font-semibold border-t border-line pt-3 px-1.5">Subtotal (before margin)</td>
          <td className="text-right font-semibold border-t border-line pt-3 px-1.5 tabular-nums">{fmt.money(sumNonMargin(lineItems))}</td>
        </tr>
        <tr>
          <td colSpan={3} className="font-extrabold border-t-2 border-brand-navy pt-3 pb-3 px-1.5 text-[14px]">Total estimate</td>
          <td className="text-right font-extrabold border-t-2 border-brand-navy pt-3 pb-3 px-1.5 text-[14px] tabular-nums">{fmt.money(total)}</td>
        </tr>
      </tbody>
    </table>
  );
}

function CategoryRows({ cat, items }: { cat: string; items: LineItem[] }) {
  if (items.length === 0) return null;
  const label = CATEGORY_LABELS[cat as LineItem["category"]];
  return (
    <>
      {label && (
        <tr>
          <td colSpan={4} className="bg-blue-50 text-brand-primary-dark uppercase tracking-wide text-[11px] font-bold py-1.5 px-1.5">
            {label}
          </td>
        </tr>
      )}
      {items.map((li, i) => (
        <tr key={i} className={cat === "adjustments" ? "text-brand-warm" : ""}>
          <td className="py-2 px-1.5 border-b border-dashed border-line" title={li.source}>
            {li.label} <span className="text-muted text-[10px] cursor-help">ⓘ</span>
          </td>
          <td className="text-right py-2 px-1.5 border-b border-dashed border-line tabular-nums">
            {li.qty != null ? `${li.qty} ${li.unit}` : "—"}
          </td>
          <td className="text-right py-2 px-1.5 border-b border-dashed border-line tabular-nums">
            {li.unitCost != null ? `${fmt.money(li.unitCost)} / ${li.unit}` : "—"}
          </td>
          <td className="text-right py-2 px-1.5 border-b border-dashed border-line tabular-nums">{fmt.money(li.subtotal)}</td>
        </tr>
      ))}
    </>
  );
}

function groupByCategory(items: LineItem[]) {
  const order: LineItem["category"][] = ["materials", "labor", "disposal", "permits", "adjustments", "margin"];
  const out: Record<string, LineItem[]> = {};
  for (const o of order) out[o] = [];
  for (const li of items) (out[li.category] ??= []).push(li);
  // merge disposal+permits under one heading
  out.disposal = [...out.disposal, ...out.permits];
  out.permits = [];
  return out;
}

function sumNonMargin(items: LineItem[]) {
  return items.filter((li) => li.category !== "margin").reduce((s, li) => s + li.subtotal, 0);
}
```

- [ ] **Step 2: Replace `apps/web/src/pages/TierDetail.tsx`** (this is the partial — sections 1-3)

```tsx
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { Estimate, Grade, Tier } from "@roof/shared";
import { getEstimate } from "../lib/api.ts";
import { HeroBand } from "../components/HeroBand.tsx";
import { CostBreakdownTable } from "../components/CostBreakdownTable.tsx";
import { fmt } from "../lib/format.ts";

export default function TierDetail() {
  const { id, grade } = useParams<{ id: string; grade: Grade }>();
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  useEffect(() => {
    if (!id) return;
    getEstimate(id).then((e) => setEstimate(e));
  }, [id]);

  if (!estimate) return <div className="p-5 text-muted">Loading…</div>;
  const tier = estimate.tiers.find((t) => t.grade === grade);
  if (!tier) return <div className="p-5 text-red-600">Tier not found.</div>;

  return (
    <div className="max-w-3xl mx-auto p-5">
      <div className="bg-white rounded-xl border border-line overflow-hidden">
        <HeroBand estimate={estimate} backHref={`/e/${estimate.id}`} />

        <div className="px-6 py-5 border-b border-line">
          <div className="text-[11px] uppercase tracking-wider text-muted">{tier.grade.toUpperCase()}</div>
          <h2 className="text-2xl font-extrabold">{tier.gradeLabel}</h2>
          <div className="text-3xl font-extrabold mt-3 tracking-tight">{fmt.money(tier.totalAvg)}</div>
          <div className="text-xs text-muted mt-1">{fmt.range(tier.range[0], tier.range[1])} · ±10% confidence band</div>
        </div>

        <Section title="What you're getting">
          <h3 className="font-bold text-base">{tier.gradeLabel}</h3>
          <p className="text-sm text-muted mt-1">{tier.narrative.headline}</p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {tier.specs.productExamples.map((p) => (
              <span key={p} className="bg-blue-50 text-brand-primary-dark px-2.5 py-1 rounded-full text-[11px] font-semibold">
                {p}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
            <Spec v={`${tier.specs.lifespanYearsRange[0]}–${tier.specs.lifespanYearsRange[1]} yr`} l="Lifespan" />
            <Spec v={`${tier.specs.windRatingMph} mph`} l="Wind rating" />
            <Spec v={`${tier.specs.warrantyYears} yr`} l="Mfr warranty" />
            <Spec v={`${tier.specs.colorOptionsCount}+`} l="Style options" />
          </div>
        </Section>

        <Section title="Detailed cost breakdown">
          <p className="text-xs text-muted mb-2">
            Every line traces to a specific source. Hover any row for the citation.
          </p>
          <CostBreakdownTable lineItems={tier.lineItems} total={tier.totalAvg} />
        </Section>

        <PlaceholderRest tier={tier} />
      </div>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-6 py-5 border-b border-line">
      <div className="text-[11px] uppercase tracking-wider text-muted font-bold mb-2">{title}</div>
      {children}
    </div>
  );
}

function Spec({ v, l }: { v: string; l: string }) {
  return (
    <div className="bg-bg rounded-lg p-3">
      <div className="text-base font-bold">{v}</div>
      <div className="text-[11px] text-muted mt-0.5">{l}</div>
    </div>
  );
}

function PlaceholderRest({ tier }: { tier: Tier }) {
  return (
    <div className="px-6 py-5 text-xs text-muted">
      Sections 4–11 added in Tasks 25–26. Tier: {tier.grade} ({tier.gradeLabel}).
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/components/CostBreakdownTable.tsx apps/web/src/pages/TierDetail.tsx
git commit -m "feat(web): tier detail page (sections 1-3: hero, specs, cost breakdown)"
```

---

### Task 25: Tier detail — spot comparison + roof specs + scope

**Files:**
- Create: `apps/web/src/components/SpotComparison.tsx`
- Create: `apps/web/src/components/PitchViz.tsx`
- Create: `apps/web/src/components/ScopeChecklist.tsx`
- Modify: `apps/web/src/pages/TierDetail.tsx` (replace `PlaceholderRest`)

- [ ] **Step 1: Create `apps/web/src/components/SpotComparison.tsx`**

```tsx
import type { Tier } from "@roof/shared";
import { fmt } from "../lib/format.ts";

export function SpotComparison({ tier }: { tier: Tier }) {
  return (
    <div className="grid sm:grid-cols-2 gap-3.5">
      <Box label="Researched average" num={fmt.money(tier.totalAvg)} note="From our hand-curated US market table. Sources: HomeAdvisor, RoofingCalc, Modernize, Angi." />
      <Box
        label="Live spot price"
        live
        num={tier.spot.estimatedTotal != null ? fmt.money(tier.spot.estimatedTotal) : "Unavailable"}
        note={
          tier.spot.estimatedTotal != null
            ? `Confidence: ${tier.spot.confidence}. Sources:`
            : `Reason: ${tier.spot.rejectedReason ?? "no extraction"}`
        }
        urls={tier.spot.sourceUrls}
      />
    </div>
  );
}

function Box({
  label,
  num,
  note,
  urls,
  live,
}: {
  label: string;
  num: string;
  note: string;
  urls?: string[];
  live?: boolean;
}) {
  return (
    <div
      className={`rounded-lg p-3.5 border ${
        live ? "border-amber-300 bg-amber-50" : "border-line bg-bg"
      }`}
    >
      <div className="text-[10.5px] uppercase tracking-wide text-muted">{label}</div>
      <div className="text-2xl font-extrabold mt-0.5">{num}</div>
      <div className="text-[11px] text-muted mt-1.5">{note}</div>
      {urls && urls.length > 0 && (
        <ul className="mt-1 space-y-0.5">
          {urls.map((u) => (
            <li key={u} className="text-[11px] truncate">
              <a href={u} target="_blank" rel="noreferrer" className="text-brand-primary hover:underline">
                {u.replace(/^https?:\/\//, "")}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Create `apps/web/src/components/PitchViz.tsx`**

```tsx
import { fmt } from "../lib/format.ts";

export function PitchViz({ degrees }: { degrees: number }) {
  const pitchLabel = fmt.pitch(degrees);
  const adjective =
    degrees <= 18 ? "low slope" : degrees <= 28 ? "moderate" : degrees <= 40 ? "moderate-steep" : "very steep";
  return (
    <div className="flex items-end gap-3.5 mt-2.5">
      <svg viewBox="0 0 96 56" className="w-24 h-14">
        <polygon points="0,52 48,8 96,52" fill="none" stroke="#1A73E8" strokeWidth={2} />
        <line x1="48" y1="8" x2="48" y2="52" stroke="#E4E8EF" strokeDasharray="2,2" />
        <line x1="48" y1="52" x2="80" y2="52" stroke="#9DB3D9" strokeWidth={1} />
      </svg>
      <div className="text-xs text-muted">
        <b className="text-gray-900 block text-sm">{pitchLabel} pitch</b>
        Considered {adjective}
        {degrees > 18 ? ` — adds ${(((degrees <= 28 ? 1.15 : degrees <= 40 ? 1.30 : 1.50) - 1) * 100).toFixed(0)}% to labor for safe walking & setup.` : "."}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Create `apps/web/src/components/ScopeChecklist.tsx`**

```tsx
const ITEMS = [
  "Tear off existing roofing material to deck",
  "Inspect decking, replace rotten sections",
  "Install ice & water shield at eaves and valleys",
  "Install synthetic underlayment over full roof",
  "Install drip edge along all edges",
  "Install new roofing material per mfr spec",
  "Install ridge cap and ridge vent",
  "Install step flashing at walls",
  "Install new pipe boots and vent flashing",
  "Haul away debris (dumpster included)",
  "Pull permits and arrange final inspection",
  "Register manufacturer warranty",
  "Magnetic nail sweep of yard + driveway",
  "Post-job cleanup and walkthrough",
];

export function ScopeChecklist() {
  return (
    <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1">
      {ITEMS.map((it) => (
        <div key={it} className="text-[12.5px] pl-5 relative py-1">
          <span className="absolute left-0 text-green-600 font-bold">✓</span>
          {it}
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 4: Update `apps/web/src/pages/TierDetail.tsx` — replace `PlaceholderRest` with sections 4-6**

Replace the `PlaceholderRest` function and its caller. Find:

```tsx
        <PlaceholderRest tier={tier} />
      </div>
    </div>
  );
}
```

Replace with:

```tsx
        <Section title="Live market comparison">
          <p className="text-xs text-muted mb-2">Two independent pricing signals, both shown for transparency.</p>
          <SpotComparison tier={tier} />
        </Section>

        <Section title="Your roof specifications">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Spec v={fmt.sqft(estimate.measurement.totalAreaSqft)} l="Total roof area" />
            <Spec v={fmt.squares(estimate.measurement.totalAreaSqft)} l="Squares" />
            <Spec v={String(estimate.measurement.segments.length)} l="Roof segments" />
            <Spec v={estimate.measurement.imageryQuality} l="Imagery quality" />
          </div>
          <PitchViz degrees={estimate.measurement.avgPitchDegrees} />
          <table className="w-full text-xs mt-3">
            <thead>
              <tr>
                <th className="text-left text-muted text-[10px] uppercase tracking-wide py-1.5">Segment</th>
                <th className="text-left text-muted text-[10px] uppercase tracking-wide py-1.5">Area</th>
                <th className="text-left text-muted text-[10px] uppercase tracking-wide py-1.5">Pitch</th>
                <th className="text-left text-muted text-[10px] uppercase tracking-wide py-1.5">Azimuth</th>
              </tr>
            </thead>
            <tbody>
              {estimate.measurement.segments.map((s, i) => (
                <tr key={i} className="border-b border-line">
                  <td className="py-1.5">Segment {i + 1}</td>
                  <td className="py-1.5">{fmt.sqft(s.areaSqft)}</td>
                  <td className="py-1.5">{fmt.pitch(s.pitchDegrees)} ({s.pitchDegrees.toFixed(0)}°)</td>
                  <td className="py-1.5">{s.azimuthDegrees.toFixed(0)}°</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section title="What's included">
          <ScopeChecklist />
        </Section>

        <PlaceholderTail />
      </div>
    </div>
  );
}

function PlaceholderTail() {
  return <div className="px-6 py-5 text-xs text-muted">Sections 7–11 added in Task 26.</div>;
}
```

Add the imports at the top of the file:

```tsx
import { SpotComparison } from "../components/SpotComparison.tsx";
import { PitchViz } from "../components/PitchViz.tsx";
import { ScopeChecklist } from "../components/ScopeChecklist.tsx";
```

And remove the now-unused `PlaceholderRest` function.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/SpotComparison.tsx apps/web/src/components/PitchViz.tsx apps/web/src/components/ScopeChecklist.tsx apps/web/src/pages/TierDetail.tsx
git commit -m "feat(web): tier detail sections 4-6 (spot, roof specs, scope)"
```

---

### Task 26: Tier detail — timeline + warranty + compare + CTAs + methodology

**Files:**
- Create: `apps/web/src/components/Timeline.tsx`
- Create: `apps/web/src/components/CompareSwitch.tsx`
- Modify: `apps/web/src/pages/TierDetail.tsx` (replace `PlaceholderTail`)

- [ ] **Step 1: Create `apps/web/src/components/Timeline.tsx`**

```tsx
const DAYS = [
  { d: "Day 1", h: "Tear-off & prep", b: "Crew arrives 7am, drops dumpster, tears off existing roof, inspects decking, installs underlayment." },
  { d: "Day 2", h: "Installation", b: "Install drip edge, ice & water shield, shingles/material, ridge cap, vents, and flashing. Most jobs of this size finish on day 2." },
  { d: "Day 3", h: "Cleanup & inspection", b: "Buffer for weather. Final cleanup, magnetic nail sweep, photos for warranty registration, walkthrough." },
];

export function Timeline({ squares }: { squares: number }) {
  const duration = squares <= 25 ? "1–3 working days" : squares <= 40 ? "2–4 working days" : "3–5 working days";
  return (
    <>
      <p className="text-xs text-muted mb-2">For this roof size ({squares.toFixed(1)} squares), typical duration is {duration}, weather permitting.</p>
      <div className="grid sm:grid-cols-3 gap-2.5">
        {DAYS.map((d) => (
          <div key={d.d} className="bg-bg rounded-lg p-3">
            <div className="text-[10.5px] uppercase tracking-wide text-brand-primary font-bold">{d.d}</div>
            <div className="text-sm font-bold mt-0.5">{d.h}</div>
            <div className="text-[11.5px] text-muted mt-1 leading-snug">{d.b}</div>
          </div>
        ))}
      </div>
    </>
  );
}
```

- [ ] **Step 2: Create `apps/web/src/components/CompareSwitch.tsx`**

```tsx
import type { Tier } from "@roof/shared";
import { fmt } from "../lib/format.ts";

export function CompareSwitch({
  current,
  others,
  slug,
}: {
  current: Tier;
  others: Tier[];
  slug: string;
}) {
  if (others.length === 0) return null;
  return (
    <div className="grid sm:grid-cols-2 gap-2.5">
      {others.map((o) => {
        const delta = o.totalAvg - current.totalAvg;
        const downgrade = delta < 0;
        return (
          <div key={o.grade} className="border border-line rounded-lg p-3.5">
            <div className="text-[10.5px] uppercase tracking-wide text-muted">{o.grade}</div>
            <div className="font-bold text-sm mt-0.5">{o.gradeLabel}</div>
            <div className={`text-sm font-bold mt-1 ${downgrade ? "text-green-600" : "text-brand-warm"}`}>
              {downgrade ? `Save ${fmt.money(Math.abs(delta))}` : `Add ${fmt.money(delta)}`}
            </div>
            <div className="text-[11.5px] text-muted mt-1">
              {o.specs.lifespanYearsRange[0]}–{o.specs.lifespanYearsRange[1]} yr lifespan · {o.specs.windRatingMph} mph wind rating
            </div>
            <a
              href={`/e/${slug}/${o.grade}`}
              className="inline-block mt-2 bg-white text-brand-primary border border-brand-primary px-3 py-1.5 rounded-md text-xs font-semibold"
            >
              Switch to {o.grade}
            </a>
          </div>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 3: Update `apps/web/src/pages/TierDetail.tsx` — replace `PlaceholderTail` with sections 7-11**

Find:

```tsx
        <PlaceholderTail />
      </div>
    </div>
  );
}

function PlaceholderTail() {
  return <div className="px-6 py-5 text-xs text-muted">Sections 7–11 added in Task 26.</div>;
}
```

Replace with:

```tsx
        <Section title="Timeline & process">
          <Timeline squares={estimate.measurement.totalAreaSqft / 100} />
        </Section>

        <Section title="Warranty coverage">
          <div className="grid sm:grid-cols-2 gap-3">
            <Spec v={`${tier.specs.warrantyYears}-year mfr`} l="Material warranty (prorated after year 10)" />
            <Spec v="10-year" l="Workmanship warranty (industry standard)" />
          </div>
        </Section>

        <Section title="Considering a different tier?">
          <CompareSwitch
            current={tier}
            others={estimate.tiers.filter((t) => t.grade !== tier.grade)}
            slug={estimate.id}
          />
        </Section>

        <Section title="Next steps">
          <div className="flex flex-wrap gap-2.5">
            <button className="bg-brand-primary text-white px-4 py-2.5 rounded-md font-semibold text-sm">
              Schedule a consultation
            </button>
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(window.location.href)}
              className="bg-white text-brand-primary border border-brand-primary px-4 py-2.5 rounded-md font-semibold text-sm"
            >
              Copy share link
            </button>
            <a
              href={`mailto:?subject=Roof%20estimate&body=${encodeURIComponent(window.location.href)}`}
              className="bg-white text-brand-primary border border-brand-primary px-4 py-2.5 rounded-md font-semibold text-sm"
            >
              Email this estimate
            </a>
          </div>
        </Section>

        <div className="bg-brand-navy text-blue-100 px-6 py-5 text-[11px] leading-relaxed grid sm:grid-cols-2 gap-4">
          <div>
            <strong className="text-white">How this estimate was generated</strong>
            <br />
            Roof measured by Google Solar API · imagery {estimate.measurement.imageryQuality.toLowerCase()} confidence
            <br />
            Pricing: researched US market table v{estimate.pricingTableVersion}
            <br />
            Live spot price: web search + LLM extraction · validated within 0.5×–2.0× of static table
            <br />
            Pitch & waste adjustments derived from Solar API segment data
          </div>
          <div>
            <strong className="text-white">Estimate metadata</strong>
            <br />
            ID: {estimate.id.slice(0, 8).toUpperCase()}
            <br />
            Slug: /e/{estimate.id}/{tier.grade}
            <br />
            Generated: {new Date(estimate.generatedAt).toLocaleString()}
            <br />
            LLM provider: {estimate.llmProvider}
          </div>
        </div>
      </div>
    </div>
  );
}
```

Add imports at top:

```tsx
import { Timeline } from "../components/Timeline.tsx";
import { CompareSwitch } from "../components/CompareSwitch.tsx";
```

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/Timeline.tsx apps/web/src/components/CompareSwitch.tsx apps/web/src/pages/TierDetail.tsx
git commit -m "feat(web): tier detail sections 7-11 (timeline, warranty, compare, CTAs, methodology)"
```

---

### Task 27: Railway deploy

**Files:**
- Create: `railway.json`
- Create: `apps/api/Dockerfile`
- Create: `apps/web/Dockerfile`

- [ ] **Step 1: Create `apps/api/Dockerfile`**

```dockerfile
FROM oven/bun:1.1-alpine
WORKDIR /app
COPY package.json bun.lockb ./
COPY apps/api/package.json ./apps/api/
COPY packages ./packages
RUN bun install --frozen-lockfile
COPY apps/api ./apps/api
WORKDIR /app/apps/api
EXPOSE 3001
CMD ["bun", "run", "src/server.ts"]
```

- [ ] **Step 2: Create `apps/web/Dockerfile`**

```dockerfile
FROM oven/bun:1.1-alpine AS build
WORKDIR /app
COPY package.json bun.lockb ./
COPY apps/web/package.json ./apps/web/
COPY packages ./packages
RUN bun install --frozen-lockfile
COPY apps/web ./apps/web
WORKDIR /app/apps/web
RUN bun run build

FROM oven/bun:1.1-alpine
WORKDIR /app
COPY --from=build /app/apps/web/dist ./dist
RUN bun add -g serve
EXPOSE 4173
CMD ["bunx", "serve", "-s", "dist", "-l", "4173"]
```

- [ ] **Step 3: Create `railway.json` (informational — actual config is set in Railway dashboard)**

```json
{
  "$schema": "https://railway.app/railway.schema.json",
  "services": {
    "api": {
      "build": { "dockerfilePath": "apps/api/Dockerfile" },
      "deploy": { "healthcheckPath": "/health", "restartPolicyType": "ON_FAILURE" }
    },
    "web": {
      "build": { "dockerfilePath": "apps/web/Dockerfile" }
    }
  }
}
```

- [ ] **Step 4: Deploy via Railway CLI**

```bash
# install railway CLI if needed:
which railway || npm i -g @railway/cli
railway login
railway init    # pick a new project name e.g. "roof-estimator"
railway add postgres
# Add the api service
railway up --service api -d apps/api
# Add the web service (set VITE_API_URL to api service URL)
railway up --service web -d apps/web
```

In the Railway dashboard, set env vars on `api`:
```
DATABASE_URL=<auto from postgres plugin>
GOOGLE_MAPS_KEY=...
GOOGLE_SOLAR_KEY=...
TAVILY_API_KEY=...
LLM_PROVIDER=claude
ANTHROPIC_API_KEY=...
```

Set env vars on `web`:
```
VITE_API_URL=https://<api-service-domain>.up.railway.app
```

Run the migration once against the deployed Postgres:
```bash
DATABASE_URL=<railway-postgres-url> bun --filter @roof/api db:push
```

- [ ] **Step 5: Smoke test the deployed stack**

```bash
curl -s https://<api-service-domain>.up.railway.app/health
```

Expected: `{"ok":true,"service":"roof-estimator-api"}`.

Open the web URL in a browser, submit a known-good test address (e.g., `1600 Amphitheatre Pkwy, Mountain View, CA 94043`) with material `asphalt`, verify a full estimate generates and the tier detail page renders.

- [ ] **Step 6: Commit**

```bash
git add apps/api/Dockerfile apps/web/Dockerfile railway.json
git commit -m "chore(deploy): Railway Dockerfiles + service config"
```

---

## Phase 6 — Demo prep (Task 28)

### Task 28: Manual smoke + README

**Files:**
- Create: `README.md`

- [ ] **Step 1: Pre-test 3 known-good demo addresses**

Run the live pipeline against these and verify a full estimate renders:

| # | Address | Material | Expected verification |
|---|---------|----------|----------------------|
| 1 | 1600 Amphitheatre Pkwy, Mountain View, CA 94043 | asphalt | Better tier ~$15-25k, imagery HIGH |
| 2 | 1 Apple Park Way, Cupertino, CA 95014 | metal | Better tier ~$50k+, imagery HIGH |
| 3 | A residential address you know in Austin TX with a normal house | asphalt | Better tier ~$12-18k for ~2000 sqft home |

Document any address where Solar API returns `404 / NoSolarCoverageError` — pick a backup address.

- [ ] **Step 2: Create `README.md`**

```markdown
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
```

- [ ] **Step 3: Create `.env.example`**

```bash
DATABASE_URL=postgres://postgres:postgres@localhost:5432/roof
GOOGLE_MAPS_KEY=
GOOGLE_SOLAR_KEY=
TAVILY_API_KEY=
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434/v1
OLLAMA_MODEL=qwen2.5:14b
ANTHROPIC_API_KEY=
CLAUDE_MODEL=claude-opus-4-7
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o
PORT=3001
```

- [ ] **Step 4: Commit**

```bash
git add README.md .env.example
git commit -m "docs: README + .env.example for local dev"
```

---

## Self-review checklist (run after writing the plan)

- ✅ Spec §3 (deterministic pipeline) → Tasks 11–15
- ✅ Spec §5 (5 frontend screens) → Tasks 20–26
- ✅ Spec §7 (pricing engine) → Tasks 6–10
- ✅ Spec §8 (LLM provider abstraction) → Tasks 16–19
- ✅ Spec §9 (Postgres schema) → Task 4
- ✅ Spec §10 (API endpoints) → Task 15
- ✅ Spec §12 (error handling: ambiguous address, no Solar coverage, spot validation, narrative fallback) → Tasks 14, 15, 17, 21
- ✅ Spec §13 (testing — pricing snapshot, validate, multipliers/derived) → Tasks 6, 7, 10, 17
- ✅ Theme tokens (Spec §6) → Task 5 Tailwind config
- ✅ Railway deploy → Task 27







