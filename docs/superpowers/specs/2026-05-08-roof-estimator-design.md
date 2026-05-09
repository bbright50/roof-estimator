# Roof Estimator — Design

**Status:** Draft for review
**Date:** 2026-05-08
**Author:** Benjamin Bright (with Claude)
**Context:** Hackathon submission, solo, 24–48h timebox. Primary judging criterion: **estimate accuracy**.

## 1. Goal

Build an end-to-end AI pipeline that takes two inputs — a property address and a desired roofing material — and produces a customer-facing estimate with three grade tiers (good / better / best) of the chosen material, including a detailed audit-quality breakdown for any selected tier.

The pipeline must be defensibly accurate. Every dollar figure must trace to a deterministic source (researched table, Solar-API-derived input, or live spot search), not a free-form LLM guess.

## 2. Success criteria

- Given a US suburban/urban address with Google Solar API coverage, the pipeline produces a 3-tier estimate within ±15% of a real local contractor quote for the same scope.
- The `/e/<slug>/<grade>` detail page shows a full line-item breakdown where every row cites a source.
- Estimate generation completes in ≤15s p95 with `LLM_PROVIDER=claude` (the demo configuration). Ollama-local may be slower; not a demo target.
- Customer-facing report is responsive (looks correct on iPhone Safari, Chrome desktop, and Android Chrome).
- Estimate persists as a shareable URL (no login required) and survives an API restart.

## 3. Pipeline architecture

### 3.1 Approach: deterministic core + LLM at the edges

All numbers come from deterministic sources. The LLM only writes prose and runs the live spot-price web search (which is then validated against the deterministic table).

```
1. Geocode address → lat/lng + address candidates (Google Geocoding)
   - If multiple candidates, return them to the UI for user disambiguation.
2. Solar API buildingInsights → roof area, per-segment area/pitch/azimuth, imagery quality
3. Pricing engine (deterministic, in-process)
   - Static pricing table × area × pitch multiplier × waste factor × regional labor index
   - Add fixed line items (tear-off, dumpster, permit, drip edge, etc.)
   - Apply contractor margin
   → 3 tier totals with line-item breakdowns
4. LLM web search (spot price)
   - Tavily search (provider: Ollama) OR native web_search tool (provider: Claude)
   - Extract per-sqft figure from top results
   - Validate against static table band (0.5×–2.0×); reject if outside
5. LLM narrative
   - Given all 3 tiers + region + material, generate per-tier headline, benefits, tradeoffs (strict JSON)
6. Persist to Postgres, return slug + estimate to UI
7. UI renders comparison view; deeper tier-detail view on click
```

### 3.2 Why this approach

- **Accuracy is auditable.** Judges can ask "where did $15,400 come from?" and we point at: roof_area × per-sqft (table) + line items (table) × pitch_multiplier (Solar API pitch) × regional_index (zip lookup) × waste (segment count) × margin.
- **LLM hallucination is contained.** The LLM never produces a price out of thin air. Spot-price extraction is bounded by a 0.5×–2.0× sanity guard against the static table.
- **Pipeline is simple.** Plain async function, six steps, each pure. Easy to test, easy to debug, easy to extend.

### 3.3 Approaches rejected

- **Agentic LLM orchestration (LLM picks which tools to call).** Rejected — accuracy is harder to defend when an LLM is making routing decisions, and the latency is worse.
- **All-LLM with web search.** Rejected — the worst story for an accuracy-judged hackathon. Numbers are at the mercy of the LLM's web reasoning.

## 4. Stack & deployment

### 4.1 Stack

| Layer | Choice |
|---|---|
| Frontend | Vite + React + TypeScript + Tailwind CSS |
| PWA | manifest.json + service-worker stub (installable, not offline-first) |
| API runtime | Bun |
| API framework | Hono |
| ORM | drizzle-orm |
| Database | Postgres (Railway managed plugin) |
| Validation | Zod (shared schemas between web + api via `packages/shared`) |
| Deployment | Railway (two services + Postgres plugin) |

### 4.2 Repo layout

```
roof-estimator/
├── apps/
│   ├── web/                  # Vite + React + TS + Tailwind PWA
│   └── api/                  # Bun + Hono server
├── packages/
│   ├── pricing/              # Pure pricing engine + static research table
│   │   └── data/pricing-table.ts
│   ├── pipeline/             # 6-step pipeline orchestration
│   ├── llm/                  # Pluggable LLM provider abstraction
│   │   ├── index.ts          # interface + registry
│   │   └── providers/
│   │       ├── ollama.ts
│   │       ├── claude.ts
│   │       └── openai.ts
│   └── shared/               # Zod schemas, types
├── docs/superpowers/specs/   # this document
├── package.json              # bun workspaces
└── railway.json              # service definitions
```

### 4.3 Railway deployment

Two services + a Postgres plugin:

- **api** — `bun run start:api` exposes pipeline endpoints. Env: `DATABASE_URL` (auto-injected), `GOOGLE_MAPS_KEY`, `GOOGLE_SOLAR_KEY`, `TAVILY_API_KEY`, `LLM_PROVIDER`, `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`.
- **web** — Vite static build served by Bun. Env: `VITE_API_URL=https://api-<project>.up.railway.app`.
- **postgres** — Railway-managed Postgres plugin.

For the demo: deploy web + api publicly with `LLM_PROVIDER=claude` (Claude has native web_search and is more reliable than running Ollama on demo-day hardware). Local development uses `LLM_PROVIDER=ollama`.

## 5. Frontend (the four screens)

### 5.1 `/` — Home: address + material picker

- Single-column form, mobile-first.
- Address input (Google Places Autocomplete optional; plain text input works).
- Material picker: **2-column grid of swatch cards** (6 materials, each with image swatch + name + tagline + price-range chip).
- CTA: "Generate Estimate" → POST to `/api/estimates`.

### 5.2 `/resolve` — Address disambiguation

Shown only when geocoding returns multiple candidates.

- Vertical list of candidate addresses (formatted address + place type chip).
- Each row is tappable; clicking re-submits the estimate with a specific Google `placeId`.
- This guarantees we never silently estimate the wrong house.

### 5.3 `/pipeline` — Pipeline progress

Shown while the pipeline runs (~10–30s end-to-end).

- Server-Sent Events (SSE) stream from `/api/estimates/:id/stream`.
- 5 progress steps: Locating roof → Measuring roof → Building tiers → Searching live prices → Writing summary.
- Each step shows a checkmark when complete; errors surface inline.

### 5.4 `/e/<slug>` — Comparison report

- Layout B (featured middle tier with "Most Popular" badge, slight lift).
- Hero: address + small satellite thumb + roof stats (sqft, squares, pitch, segments, imagery quality).
- Material confirmation bar.
- 3 tier cards side-by-side (desktop) / stacked (mobile). Each shows tier name, grade name, total $, range, researched-avg + spot-price split, 3–4 benefit bullets, "Choose <tier>" CTA.
- Methodology footer.

### 5.5 `/e/<slug>/<grade>` — Tier detail report

The deep-dive after a customer picks a tier. Eleven sections (see mockup `/.superpowers/brainstorm/.../tier-detail.html` for full fidelity):

1. Hero band (price + range + confidence badges + back link)
2. What you're getting (product examples chips, lifespan, warranty, wind rating, color options)
3. Detailed cost breakdown — line-item table with hover-tooltip source citations
4. Live market comparison (researched avg vs Tavily spot, with source links)
5. Roof specifications (per-segment table + pitch SVG visualization)
6. What's included (14-item scope checklist)
7. Timeline & process (3-day breakdown)
8. Warranty (manufacturer + workmanship)
9. Compare other tiers (quick-switch cards: "Save $X" / "Add $Y")
10. Next-step CTAs (schedule consultation, copy share link, email)
11. Methodology footer (sources, LLM provider, pricing-table version, generated timestamp)

## 6. Theme

Inspired by JobNimbus.com — confident, contractor-savvy, professional B2B SaaS energy.

```
--brand-primary:      #1A73E8   (CTAs, focus rings, primary links)
--brand-primary-dark: #0F4FB8   (hover, active)
--brand-navy:         #0E1F3A   (footer, dark headers)
--brand-warm:         #F59E0B   ("Most Popular" badge, accent highlights)
--bg:                 #F7F9FC
--surface:            #FFFFFF
--line:               #E4E8EF
--text:               #1F2937
--muted:              #6B7280
--success:            #16A34A
--error:              #DC2626

font-sans:            'Inter', system-ui, -apple-system, sans-serif
heading-weight:       700
```

Voice: confident, contractor-savvy, plain-language. Avoid marketing whimsy on customer-facing report (the estimate is a financial document).

## 7. Pricing engine — the accuracy heart

Single pure function: `priceTier(input) → TierPrice`.

### 7.1 Inputs

```ts
interface PriceTierInput {
  roofAreaSqft: number;        // sum of Solar API segment areas
  avgPitchDegrees: number;     // area-weighted average across segments
  zip: string;                 // from geocoding (full 5-digit)
  segmentCount: number;        // Solar API segment count (waste/cuts proxy)
  material: 'asphalt' | 'metal' | 'tile' | 'slate' | 'shake' | 'flat';
  grade: 'good' | 'better' | 'best';
}
```

### 7.2 Units convention

The roofing industry prices by the **square** (1 square = 100 sqft). The static table stores per-square costs (`matCostPerSquare`, `laborCostPerSquare`); the engine converts:

```
squares = roofAreaSqft / 100
```

All `× area` references below use `squares` when the table unit is per-square, and raw `roofAreaSqft` when the table unit is per-sqft. Linear-foot items (`/lf`) use derived lengths defined in 7.3.

### 7.3 Derived quantities (from Solar API + heuristics)

Solar API gives total area and per-segment area + pitch + azimuth, but not edge lengths. We derive the linear-foot quantities heuristically:

```
perimeter_lf      ≈ 4 × √roofAreaSqft               (rectangular footprint approximation)
eave_lf           ≈ perimeter_lf × 0.5              (typically ~half of perimeter is eave)
valley_lf         ≈ max(0, segmentCount - 1) × 18   (~18 lf valley per segment join)
ridge_lf          ≈ Σ √(segmentArea_i)              (one ridge per segment, length ≈ √area)
iceWaterShield_lf ≈ eave_lf + valley_lf
dripEdge_lf       ≈ perimeter_lf
```

These heuristics are documented in the methodology footer so judges can audit. Replacing them with an outline-tracing pass on the Solar API segment polygons is a future improvement (out of scope for the hackathon).

### 7.4 Computation

```
squares = roofAreaSqft / 100

1. matBase   = TABLE[material][grade].matCostPerSquare   × squares
2. laborBase = TABLE[material][grade].laborCostPerSquare × squares

3. pitchMultiplier:
     1.00 for 0–18°  (low slope)
     1.15 for 19–28° (moderate)
     1.30 for 29–38° (steep)
     1.50 for 39°+   (very steep — fall protection required)

4. wasteMultiplier = 1 + (0.10 + 0.02 × max(0, segmentCount - 2))
     // 12% baseline for a 2-segment roof, +2% per additional segment

5. regionalLabor = REGION_INDEX[zip3]      // first 3 zip digits
     // Hand-curated lookup for ~50 zip3 prefixes; fallback 1.00 if unknown

6. laborAdjusted = laborBase × pitchMultiplier × regionalLabor
7. matAdjusted   = matBase × wasteMultiplier

8. Scope add-ons (fixed line items per tier):
   - tearOff:        $80/sq         × squares
   - underlayment:   $25/sq         × squares
   - dripEdge:       $2.10/lf       × dripEdge_lf
   - iceWaterShield: $1.25/lf       × iceWaterShield_lf
   - ridgeCap:       $4.80/lf       × ridge_lf
   - flashingVents:  $180 flat
   - dumpster:       $475 flat (≤30 squares), $675 flat (>30 squares)
   - permit:         lookup by zip3 (defaults $250)

9. subtotal = matAdjusted + laborAdjusted + sum(scopeAddOns)
10. totalAvg = subtotal × (1 + 0.18)   // 18% contractor margin

11. range = [totalAvg × 0.90, totalAvg × 1.10]   // ±10% confidence band
```

### 7.3 Output

```ts
interface TierPrice {
  totalAvg: number;
  range: [number, number];
  lineItems: LineItem[];        // fully expanded for the detail-page table
  breakdown: {
    matBase: number;
    laborBase: number;
    pitchMultiplier: number;
    regionalLabor: number;
    wasteMultiplier: number;
    margin: number;
  };
}

interface LineItem {
  category: 'materials' | 'labor' | 'disposal' | 'permits' | 'adjustments' | 'margin';
  label: string;
  qty: number | null;
  unit: string;            // "sq" | "lf" | "ea" | "—"
  unitCost: number | null; // null for adjustments expressed as multipliers
  subtotal: number;
  source: string;          // citation string for hover tooltip
}
```

### 7.5 Static research table

`packages/pricing/data/pricing-table.ts` — hand-curated from HomeAdvisor, RoofingCalc.com, Modernize, and Angi National Cost Guide. Per `(material, grade)` entry includes:

- `matCostPerSquare`, `laborCostPerSquare`  (per 100 sqft, industry convention)
- `productExamples[]` (e.g., "GAF Timberline HDZ", "CertainTeed Landmark")
- `lifespanYearsRange: [number, number]`
- `warrantyYears`
- `windRatingMph`
- `colorOptionsCount`
- `benefits[]`, `tradeoffs[]` (used as fallback when LLM narrative fails)
- Inline source citations as comments

Per-cell sourcing is required so judges can audit the table.

### 7.6 Region index

`packages/pricing/data/region-index.ts` — zip3 → labor cost-of-living multiplier. ~50 most populous zip3 prefixes with citations to BLS Construction Cost Index. Unknown zip3s default to 1.00.

## 8. LLM provider abstraction (pluggable)

The pipeline must be able to switch LLM providers (Ollama / Claude / OpenAI / future) by changing one env variable. No pipeline code changes when swapping.

### 8.1 Interface

```ts
// packages/llm/index.ts
export interface LlmProvider {
  name: string;
  webSearchSpotPrice(input: SpotPriceInput): Promise<SpotPriceResult>;
  writeTierNarrative(input: NarrativeInput): Promise<NarrativeResult>;
}

export interface SpotPriceInput {
  material: string;
  gradeLabel: string;     // e.g. "Architectural Shingle"
  city: string;
  state: string;
  year: number;
}

export interface SpotPriceResult {
  perSqft: number | null;          // null if no usable extraction
  confidence: 'low' | 'med' | 'high';
  sourceUrls: string[];
  rawSnippets?: string[];          // for debugging
}

export interface NarrativeInput {
  material: string;
  region: string;
  tiers: Array<{ grade: string; gradeLabel: string; total: number; specs: object }>;
}

export interface NarrativeResult {
  tiers: Array<{
    grade: string;
    headline: string;
    benefits: string[];   // 4 items
    tradeoffs: string[];  // 2 items
  }>;
}
```

### 8.2 Registry

```ts
const PROVIDERS: Record<string, () => LlmProvider> = {
  ollama: () => new OllamaProvider({
    model: env.OLLAMA_MODEL ?? 'qwen2.5:14b',
    baseUrl: env.OLLAMA_BASE_URL ?? 'http://localhost:11434/v1',
    tavilyApiKey: env.TAVILY_API_KEY,
  }),
  claude: () => new ClaudeProvider({
    model: env.CLAUDE_MODEL ?? 'claude-opus-4-7',
    apiKey: env.ANTHROPIC_API_KEY,
  }),
  openai: () => new OpenAIProvider({
    model: env.OPENAI_MODEL ?? 'gpt-4o',
    apiKey: env.OPENAI_API_KEY,
    tavilyApiKey: env.TAVILY_API_KEY,
  }),
};

export function getLlm(): LlmProvider {
  const provider = env.LLM_PROVIDER ?? 'ollama';
  const factory = PROVIDERS[provider];
  if (!factory) throw new Error(`Unknown LLM_PROVIDER: ${provider}`);
  return factory();
}
```

To add a new provider: implement `LlmProvider`, add a line to the registry. No pipeline code touched.

### 8.3 Provider notes

- **Ollama** uses the OpenAI SDK pointed at `http://localhost:11434/v1`. Default model `qwen2.5:14b` (good JSON-mode + instruction following). Web search via **Tavily API** (free tier, 1000 reqs/mo) — Tavily returns clean snippets that get fed to the model for $/sqft extraction.
- **Claude** uses `@anthropic-ai/sdk` with the native `web_search_20250305` tool — single API call handles both search and extraction.
- **OpenAI** uses the OpenAI SDK with hosted models. Native web search if available on the model, else Tavily.

### 8.3.1 LLM call count per estimate

- **Spot price**: `webSearchSpotPrice` is called **once per tier** (3 calls per estimate). Per-tier search yields a more focused $/sqft extraction than a single broad search asking the model to return three numbers. Tavily free tier (1000 req/mo) easily covers expected hackathon volume.
- **Narrative**: `writeTierNarrative` is called **once total**, batched across all 3 tiers (one prompt → JSON with three tier objects).

Total: ~4 LLM-related calls per estimate, in parallel where possible (the 3 spot searches run concurrently; narrative runs after).

### 8.4 Spot-price validation

After any provider returns a `SpotPriceResult`, the pipeline:

1. Computes the static-table dollar equivalent for the same tier and area.
2. Compares the spot $/sqft to the static $/sqft.
3. If outside `[0.5×, 2.0×]`, sets `spotPrice = null` and the UI shows "Live spot price unavailable" — the static-table number remains, the report stays accurate.

This prevents a hallucinated or scraped-wrong number from torpedoing accuracy.

### 8.5 Narrative output validation

The narrative response is parsed with Zod. On parse failure, retry once with a stricter "respond ONLY with JSON" prompt. On second failure, fall back to a generated narrative built from the static table's `benefits[]` and `tradeoffs[]` arrays.

## 9. Data model

Single Postgres table. drizzle-orm migration generated once.

```ts
// packages/shared/schema.ts (drizzle)
export const estimates = pgTable('estimates', {
  id:                   uuid('id').primaryKey().defaultRandom(),
  createdAt:            timestamp('created_at').defaultNow().notNull(),

  // input
  address:              text('address').notNull(),
  placeId:              text('place_id'),                 // Google Places stable ID
  lat:                  numeric('lat'),
  lng:                  numeric('lng'),
  material:             text('material').notNull(),       // 'asphalt' | 'metal' | ...

  // measurement
  roofAreaSqft:         numeric('roof_area_sqft'),
  avgPitchDegrees:      numeric('avg_pitch_degrees'),
  segmentCount:         integer('segment_count'),
  imageryQuality:       text('imagery_quality'),          // 'HIGH' | 'MEDIUM' | 'LOW'
  solarApiRaw:          jsonb('solar_api_raw'),           // full buildingInsights for audit

  // output
  tiers:                jsonb('tiers').notNull(),         // [{ grade, totalAvg, range, lineItems, breakdown, spot, narrative, specs }]

  // traceability
  pricingTableVersion:  text('pricing_table_version'),    // e.g. "2026-05-08"
  llmProvider:          text('llm_provider'),             // e.g. "ollama:qwen2.5:14b"
  generatedAt:          timestamp('generated_at').notNull(),
});
```

The `id` doubles as the public slug (`/e/<id>`). The grade is appended in the URL (`/e/<id>/<grade>`) but is not a separate row — the tier-detail page reads the relevant entry from `tiers` by grade.

### 9.1 Why jsonb for tiers

- Schema can evolve without migrations during the hackathon (we'll iterate on the line-item structure).
- Single read fetches the whole estimate.
- Easy audit trail — judges can see the raw structured estimate.

## 10. API endpoints

```
POST /api/estimates
  Body: { address: string, placeId?: string, material: string }
  Behavior:
    1. Geocode (skip if placeId provided)
    2. If multiple candidates: 200 { status: 'ambiguous', candidates: [...] }
    3. Otherwise: kick off pipeline, persist row, return 201 { id, slug }

GET /api/estimates/:id
  Returns the full estimate row.

GET /api/estimates/:id/stream
  Server-Sent Events while pipeline runs. Events:
    { step: 'geocode' | 'measure' | 'price' | 'spot' | 'narrative', status: 'start' | 'done' | 'error', detail?: ... }

GET /e/:id              (web)  → comparison report
GET /e/:id/:grade       (web)  → tier detail report
```

## 11. UX flow (state machine)

```
[ Home / ] --submit--> POST /api/estimates
                          |
              ambiguous? -+-> [ /resolve ] --pick--> POST again with placeId
                          |                              |
                       single                            v
                          |                       [ /pipeline ] (SSE)
                          v                              |
                   [ /pipeline ] (SSE) -----------------+
                          |
                       complete
                          v
                    [ /e/<slug> ]   (comparison, Layout B)
                          |
                    [Choose tier]
                          v
                  [ /e/<slug>/<grade> ]   (detail report, 11 sections)
```

## 12. Error handling

| Failure mode | Response |
|---|---|
| Geocode returns 0 matches | UI shows "Address not found. Try a full street address with city/state." |
| Geocode returns multiple matches | `/resolve` flow surfaces candidates; user picks |
| Solar API has no roof imagery | UI shows "Roof imagery isn't available for this address. Try another US address." Estimate is not persisted. |
| Solar API imagery quality LOW | Estimate proceeds; report shows a "Lower-confidence imagery" badge |
| Tavily / spot-price search fails | `spotPrice = null`; UI shows "Live spot price unavailable", static table renders normally |
| LLM JSON parse fails | Retry once; on second failure fall back to template narrative built from table |
| LLM provider env unset/invalid | API errors at startup with a clear message; deploy fails fast |
| Pricing table miss (unknown grade) | 5xx — programmer error, not user-facing |

## 13. Testing

### Unit
- `pricing/priceTier` — pure function, snapshot-tested with 6 inputs (one per material × `better` grade for a 2,140 sqft Austin house). Snapshots pinned so regression is obvious.
- `pricing/pitchMultiplier`, `pricing/wasteMultiplier`, `pricing/regionalLookup` — table-driven tests.
- `llm/spotPriceValidator` — guard tests (in-band passes, out-of-band rejects).

### Integration
- `pipeline/runEstimate` — mocks geocode, Solar API, and LLM provider at the HTTP-client boundary. Verifies end-to-end shape, error propagation, slug generation.

### Manual smoke (pre-demo)
- 3 known-good test addresses with documented expected ranges.
- Run pipeline against each with both `LLM_PROVIDER=ollama` and `LLM_PROVIDER=claude`, eyeball reports.

## 14. Out of scope (explicit, in service of the 24–48h timebox)

- Authentication / accounts / contractor login
- Estimate history / dashboard / "my estimates" list
- Email-to-customer flow / transactional email integration
- PDF export (the web URL IS the artifact)
- Native iOS / Android binaries
- Damage / condition assessment (always assumes tear-off + replace)
- Adjustable contractor margin slider (fixed at 18%, documented in methodology)
- Multi-tenant / contractor-owned pricing
- Image upload / drone photo CV analysis
- Offline-first PWA caching (manifest + installable only)
- Roof complexity score beyond segment count (no separate dormer/valley counting)

These can each be their own spec later if the project continues past the hackathon.

## 15. Risks & fallbacks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Solar API doesn't cover demo address | Medium | Pre-test all demo addresses; have 2–3 backup addresses memorized |
| Tavily web search rate-limited / down | Low | Spot-price column degrades gracefully; static table still produces a report |
| Ollama too slow on demo hardware | Medium | `LLM_PROVIDER=claude` env flip; documented in deploy notes |
| LLM JSON output drifts | Medium | Zod validation + 1 retry + template fallback (Section 8.5) |
| Hallucinated spot price | Medium | 0.5×–2.0× sanity guard against static table (Section 8.4) |
| Geocoding ambiguity (typos, rural) | Low | `/resolve` UI gives the user explicit control |
| Pricing-table cell wrong | Low | Inline source comments make audit easy; eyeball pass before demo |

## 16. Build phases (suggested)

Rough ordering for the 24–48h timebox; final ordering will be the implementation plan's concern.

1. **Foundation** — repo scaffold, Bun workspaces, Hono server, Vite app, Postgres + drizzle, Railway deploy of the empty shell (so we know deploy works).
2. **Pricing engine + static table** — pure module; the smallest accurate tier produced from a hardcoded test input. This is the foundation of accuracy; nail it first.
3. **Geocoding + Solar API + pipeline orchestration** — wire real measurement into the pricing engine; first real estimate end-to-end.
4. **LLM provider abstraction + Ollama narrative + Tavily spot price + Claude provider** — fold AI in.
5. **Frontend: home + material picker + comparison view (Layout B)** — first user-visible artifact.
6. **Frontend: tier detail view (11 sections)** — the audit-quality artifact.
7. **Frontend: address disambiguation + pipeline progress SSE** — flow polish.
8. **Theme pass + responsive QA + manual smoke on 3 test addresses** — accuracy review + demo prep.
