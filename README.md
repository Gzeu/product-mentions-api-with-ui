# Product Mentions Aggregator API

> **Use this tool when you need real recent online opinions, complaints, questions or reviews about a
> specific product or brand from the last 3 months.**

One endpoint (`GET /v1/mentions`) that an autonomous agent can call without any parsing gymnastics:
it scrapes Reddit (posts **and** their comments), general web search, and optionally X, then returns
sentiment, categorized complaints / questions / praise, sample posts and keyword frequencies as a
single flat JSON object.

- **Agent-first docs** — [`docs/SKILL.md`](docs/SKILL.md) (also served live at `/v1/skill.md`) and
  OpenAPI 3.1 at `/v1/openapi.json`.
- **Predictable output** — every array always present, percentages always sum to 100, no overlaps
  between arrays, no pagination, no cursors.
- **Sandbox key** — `sk_test_sandbox` returns realistic sample data with zero scraping and zero cost.
- **Bundled web UI** — a zero-dependency interface served at `/` (search form, sentiment breakdown,
  categorized mentions, usage/receipts), bilingual RO/EN, mobile-friendly. Same-origin, so it calls
  `/v1/mentions` directly.
- **Guardrails** — API-key auth, per-minute + per-day rate limits, a **daily USD spend cap per key**
  enforced *before* scraping, and a **receipt for every call**.
- **Deploy anywhere** — Vercel, Railway, or Docker, in one command.

---

## 1. Architecture

```
                 GET /v1/mentions?product=…&days=90&limit=50&source=all
                                   │
        ┌──────────────────────────┴───────────────────────────┐
        │  Express app (src/app.js)                            │
        │  requestId → auth(x-api-key) → rateLimit → cap gate  │   ← src/middleware/*
        └──────────────────────────┬───────────────────────────┘
                                   │
                        cache?  ───┴───  no → orchestrator (fan-out, allSettled)
                                   │            ├── sources/reddit.js   OAuth → public .json → site:reddit.com fallback
                                   │            ├── sources/web.js      tavily | exa | serpapi
                                   │            └── sources/twitter.js  X API v2 (optional)
                                   │
                     normalize → dedupe → relevance filter
                                   │
             sentiment (lexicon+negation) → classify (complaint/question/praise) → keywords (1-2 grams)
                                   │
                        aggregate → exact response schema (src/analysis/aggregate.js)
                                   │
        receipts + spend counters + key stats → store (Redis ▸ file ▸ memory)
```

Why Node + Express: the entire contract is JSON, and Node lets the same code run unchanged as a
long-lived container (Railway/Fly/Docker) *and* as a serverless function (Vercel) with no adapter
layer — which matters when agents hammer the endpoint as a tool call. (A FastAPI version would work
equally well; this one keeps the fan-out/streaming logic in one language shared with most agent
runtimes.)

### Project layout

```
src/
  app.js                 Express wiring
  server.js              long-lived server entry (Railway / Docker)
  config.js              env parsing, key generation, resolvers
  middleware/            requestId, auth, rateLimit, error handling
  routes/                mentions, usage/receipts, admin, meta (health/openapi/skill)
  sources/               reddit, web (tavily/exa/serpapi), twitter, sandbox fixtures, registry
  analysis/              sentiment, classify, keywords, aggregate
  services/              orchestrator, cache, cost, receipts, usage, keys
  store/                 memory, file, redis (Upstash REST or ioredis)
  docs/                  openapi.js (canonical spec), skill.js (generated from docs/SKILL.md)
api/index.js             Vercel serverless entry
public/                  bundled web UI (index.html + styles.css + app.js, no build step)
scripts/                 create-key.js, list-keys.js, revoke-key.js
docs/                    SKILL.md, openapi.yaml, BILLING.md
test/                    node:test suites (analysis + full API)
```

## 2. Quickstart (local)

```bash
cp .env.example .env          # .env is pre-filled with working local defaults
npm install
npm run dev                   # http://localhost:8080
```

Open **http://localhost:8080** for the bundled web UI (it pre-fills the sandbox key), or hit the API
directly:

```bash
# sandbox key: no scraping, no cost, full response shape
curl -s "http://localhost:8080/v1/mentions?product=standing%20desk&limit=5" \
  -H "x-api-key: sk_test_sandbox" | jq
```

Run the tests with `npm test` (no external services or API keys needed — the suites use the sandbox
path and a memory store).

### Web UI (bundled, at `/`)

`public/` is plain HTML/CSS/ES-module JS — no bundler, no dependencies, no build step. It is served
statically by `src/app.js` (and by Vercel's static hosting when deployed there), and it talks to the
same-origin `/v1` endpoints.

- **Search form** — product, period (7–365 days), source filter, results-per-section slider.
- **Results** — sentiment bar with counts, top-keyword chips, warnings, and tabbed
  complaints / questions / praise / sample posts, each item linking back to its source.
- **Metadata** — `total_mentions`, `sources_used`, `cost_usd` (cache/sandbox calls show *gratuit*),
  `partial`, `cached`, plus the receipt id and request id with copy buttons, a raw-JSON view, a
  download-as-JSON button and a *copy as cURL* button.
- **Key & spend** — reads `GET /v1/usage` and `GET /v1/receipts` for the current key.
- **Key handling** — the key is kept only in `localStorage`; the UI never sees `ADMIN_TOKEN`. First-time
  visitors get the sandbox key advertised by `GET /v1/public-config` (see `PUBLIC_SANDBOX_KEY`), so the
  UI is usable with zero configuration. A live key can be pasted in the "Cheie API" section.
- **RO/EN toggle** — Romanian by default, English one click away; the choice is remembered.

Shareable links work too: `/?product=dyson+v15&days=180&source=web` pre-fills the form and runs the
search on load.

## 3. Configuration

Everything is env-driven; see [`.env.example`](.env.example) for the annotated list. The important ones:

| Variable | Purpose |
|---|---|
| `API_KEYS` | Bootstrap keys, `key:name:dailyCapUsd:rpm` (comma-separated) |
| `SANDBOX_API_KEYS` | Keys that return sample data (default `sk_test_sandbox`) |
| `PUBLIC_SANDBOX_KEY` | Key the web UI pre-fills for visitors (defaults to `sk_test_sandbox`; empty = force users to paste a key). Never set a live key here. |
| `ADMIN_TOKEN` | Enables `/admin/*` key management. **Required in production.** |
| `DEFAULT_DAILY_CAP_USD` | Cap for new keys (default `5`) |
| `RATE_LIMIT_PER_MINUTE` / `RATE_LIMIT_PER_DAY` | Request limits per key |
| `STORE_DRIVER` | `auto` ▸ redis if configured, else file locally / memory serverless |
| `UPSTASH_REDIS_REST_URL` + `_TOKEN`, or `REDIS_URL` | Persistent keys, receipts, spend and cache |
| `REDDIT_CLIENT_ID` / `REDDIT_CLIENT_SECRET` | Reddit OAuth (strongly recommended in production) |
| `WEB_PROVIDER` + `TAVILY_API_KEY` / `EXA_API_KEY` / `SERPAPI_API_KEY` | Web mentions (whichever key is present) |
| `TWITTER_BEARER_TOKEN` | Optional X source (needs a paid X API tier) |
| `COST_*` | Your real per-request costs — drives caps and receipts |
| `CACHE_TTL_SECONDS` | Identical-request cache TTL (default 600; cache hits are free) |

Data sources degrade gracefully: with **no** third-party keys at all the service still runs on
Reddit's public JSON endpoints (unreliable from datacenter IPs — use OAuth in production). The best
cheap stack is **Reddit OAuth (free) + Tavily (generous free tier)**.

## 4. Deploy

### Vercel (serverless)

```bash
npm i -g vercel
vercel            # first run links the project
vercel --prod     # deploy
```

Set the env vars in the Vercel dashboard (or `vercel env add`). **Serverless needs a shared store** —
add Upstash Redis (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) or keys/receipts/spend will
be per-instance. `vercel.json` routes everything to `api/index.js`.

### Railway (container)

```bash
npm i -g @railway/cli
railway login
railway init
railway up                       # builds the Dockerfile, health-checks /v1/health
```

Add a Redis service and set `REDIS_URL=${{Redis.REDIS_URL}}` (Railway injects it). `railway.json`
already sets the start command and healthcheck path.

### Docker / any VPS

```bash
docker build -t mentions-api .
docker run -p 8080:8080 --env-file .env mentions-api
```

### Post-deploy smoke test

```bash
BASE=https://your-deployment
curl -s "$BASE/v1/health" | jq .status
curl -s "$BASE/v1/mentions?product=electric%20toothbrush&limit=3" -H "x-api-key: sk_test_sandbox" | jq .sentiment_summary
# create a real key (never hardcode ADMIN_TOKEN in client code)
curl -s -X POST "$BASE/admin/keys" -H "x-admin-token: $ADMIN_TOKEN" -H 'content-type: application/json' \
  -d '{"name":"my-agent","daily_cap_usd":5,"rate_limit_per_minute":30}' | jq .api_key
```

## 5. API key management

Three ways, pick one:

```bash
# 1. Script (uses the same store as the server)
node scripts/create-key.js --name acme --daily-cap 5 --rpm 30
node scripts/create-key.js --name ci --sandbox
node scripts/create-key.js --update key_ab12cd34 --daily-cap 25
node scripts/list-keys.js
node scripts/revoke-key.js key_ab12cd34

# 2. Admin HTTP API
curl -X POST "$BASE/admin/keys" -H "x-admin-token: $ADMIN_TOKEN" -H 'content-type: application/json' \
  -d '{"name":"partner","daily_cap_usd":20}'
curl -X PATCH "$BASE/admin/keys/$KEY_ID" -H "x-admin-token: $ADMIN_TOKEN" \
  -H 'content-type: application/json' -d '{"daily_cap_usd":50}'
curl -X DELETE "$BASE/admin/keys/$KEY_ID" -H "x-admin-token: $ADMIN_TOKEN"

# 3. Env bootstrap (simplest for one or two keys)
API_KEYS=sk_live_abc:main:5:60
```

Only the SHA-256 hash of a key is persisted; the plaintext is shown exactly once at creation.

## 6. Documentation deliverables

| File | What it is |
|---|---|
| [`docs/SKILL.md`](docs/SKILL.md) | The agent skill file — ready to list on skills.sh / agentskills.io / clawhub. Includes the *Use when* sentence, parameter table, annotated response schema, error table, sandbox info, recipes, and a ready-to-paste function-calling tool definition. |
| [`docs/openapi.yaml`](docs/openapi.yaml) | OpenAPI 3.1 spec (human copy). |
| `src/docs/openapi.js` | **Canonical** spec object, served at `GET /v1/openapi.json`. |
| `GET /v1/skill.md` | The skill doc, served live so any agent can fetch it from the deployment. |
| [`docs/BILLING.md`](docs/BILLING.md) | How cost, receipts, caps and rate limits work. |

## 7. Billing & receipts (short version)

Every call writes one **receipt**: timestamp, `product`, request params, `sources_used`, `cost_usd`,
`duration_ms`, `status`, and a `result_summary` (total mentions, sentiment split, per-array counts,
top keywords). Fetch your own with `GET /v1/receipts`; an operator can fetch all with
`GET /admin/receipts`.

Cost is per *upstream request actually made*, using the `COST_*` env values — a cache hit or a sandbox
call costs **$0** but is still receipted. A key's `daily_cap_usd` is enforced **before** scraping using
a worst-case estimate, so a nearly-exhausted key cannot slip one last expensive call through; the
refusal is a `429` with `error.code = "daily_cap_exceeded"` and the exact numbers in `error.details`.
See [`docs/BILLING.md`](docs/BILLING.md) for the full model.

## 8. Design notes / limitations

- **Sentiment is a lexicon** (deterministic, dependency-free, no per-call model cost) with negation and
  intensifier handling. It is intentionally conservative: sarcasm and domain-specific irony can be
  misread, so the text is always returned alongside the label for the agent to judge.
- **Relevance filter**: an item is kept only if it contains the product phrase or enough of its
  significant tokens, which keeps generic web hits out of the corpus.
- **Reddit's anonymous `.json` endpoints** are rate-limited and often blocked from cloud IPs. The
  orchestrator falls back to `site:reddit.com` searches through the web provider and flags the
  degradation in `warnings` instead of failing the call.
- **X/Twitter** is implemented but only useful with a paid API tier; it stays off unless
  `TWITTER_BEARER_TOKEN` is set.
- **No HTML scraping of retailer sites** is performed — ToS-hostile and brittle. Web mentions come from
  a search API that returns titles/snippets/URLs.
- Rate limiting, cache, keys, receipts and spend counters live in the store; without Redis on a
  serverless platform they are per-instance (the `memory` driver warns about this at boot).

## 9. Security

- Keys are stored as SHA-256 hashes; admin routes compare `ADMIN_TOKEN` in constant time and are
  disabled entirely when it is unset.
- Never ship `ADMIN_TOKEN` or live API keys into client-side code, a generator, or a repo.
- Upstream provider keys stay server-side only; they are never echoed in responses.
- `x-request-id` on every response/log makes an abuse report traceable end to end.

MIT licensed.
