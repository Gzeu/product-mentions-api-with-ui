---
name: product-mentions
description: Get real recent online opinions, complaints, questions and reviews about a product or brand from the last 3 months (Reddit + web), returned as clean structured JSON.
version: 1.0.0
license: MIT
homepage: https://github.com/your-org/product-mentions-aggregator-api
tags:
  - market-research
  - reviews
  - sentiment-analysis
  - reddit
  - product-development
  - lead-generation
  - ad-copy
---

# Product Mentions Aggregator

**Use this tool when you need real recent online opinions, complaints, questions or reviews about a
specific product or brand from the last 3 months.**

It searches Reddit (posts **and** the comments underneath them), general web search, and optionally X,
then returns one flat JSON object with sentiment, categorized complaints / questions / praise,
the highest-engagement sample posts, and keyword frequency.

---

## 1. Quickstart

```bash
curl -s "https://YOUR-DEPLOYMENT/v1/mentions?product=standing%20desk&days=90&limit=50&source=all" \
  -H "x-api-key: $MENTIONS_API_KEY"
```

Everything you need is in that one response. There is no pagination, no cursor, no second call.

## 2. Authentication

Send your key in the `x-api-key` header (or `Authorization: Bearer <key>`):

```
x-api-key: pmk_live_xxxxxxxxxxxxxxxxxxxx
```

A **sandbox key** (default: `sk_test_sandbox`) returns deterministic sample data for any product,
costs nothing, and never touches the network. Use it to build and test your integration, then swap in
a live key — the response shape is byte-for-byte identical.

## 3. Endpoint

`GET /v1/mentions`

| Parameter | Type | Required | Default | Notes |
|---|---|---|---|---|
| `product` | string | **yes** | — | Product name or brand. 2–140 chars. e.g. `protein powder`, `electric toothbrush`, `Dyson V15`. |
| `days` | integer | no | `90` | Look-back window, 1–365. `90` = "last 3 months". |
| `limit` | integer | no | `50` | Max items returned **per array**. 1–200. |
| `source` | string | no | `all` | `all`, `reddit`, `web`, `x`, or a comma-separated mix like `reddit,web`. |

## 4. Response

Always the same top-level keys, always present (arrays may be empty):

```jsonc
{
  "product": "standing desk",              // string  — echoed back, normalized
  "period": "last 90 days",                // string  — human label for the window
  "days": 90,                              // integer — window used
  "total_mentions": 128,                   // integer — how many mentions were analysed
  "sentiment_summary": { "positive": 58, "neutral": 27, "negative": 15 }, // integers, sum to 100
  "complaints": [ Mention ],               // negative mentions, defect + service complaints
  "questions":  [ Mention ],               // buying-intent and support questions
  "praise":     [ Mention ],               // positive mentions and recommendations
  "sample_posts": [ Mention ],             // highest-engagement leftovers (never duplicates above)
  "top_keywords": [ { "keyword": "wobble", "count": 31 } ],
  "sources_used": ["reddit", "web"],       // which sources actually answered

  // ── extras, stable and safe to rely on ──
  "sentiment_counts": { "positive": 74, "neutral": 35, "negative": 19 },
  "generated_at": "2026-09-16T10:00:00.000Z",
  "cached": false,                         // true => served from cache, cost 0
  "partial": false,                        // true => at least one requested source failed
  "sandbox": false,                        // true => sample data, not real scraping
  "request_id": "req_1f2e3d4c5b6a",        // quote this in support requests
  "receipt_id": "rcpt_9a8b7c6d5e4f",       // billing receipt for this exact call
  "cost_usd": 0.0185,                      // what this call cost the account
  "warnings": []                           // non-fatal issues, see §7
}
```

### `Mention` object

```jsonc
{
  "text": "The motor gave out after about three months of daily use.", // cleaned, ≤600 chars, HTML stripped
  "source": "reddit",              // "reddit" | "web" | "x"
  "date": "2026-07-02T14:11:00.000Z", // ISO-8601, or null if the source doesn't publish one
  "url": "https://www.reddit.com/r/StandingDesk/comments/abc123/example/",
  "author": "u/example_user",      // u/name on Reddit, hostname on web, id on X, or null
  "engagement": 214,               // upvotes+comments (Reddit), likes+reposts (X), 0 for web
  "sentiment": "negative"          // "positive" | "neutral" | "negative"
}
```

### Guarantees you can build on

- The object is **flat** — no nested envelopes, no `data.docs[0].source._source`.
- Every array is present even when empty; arrays are ordered most-relevant-first.
- Percentages are integers and **always sum to exactly 100**.
- An item appears in at most one array — `complaints`, `questions`, `praise` and `sample_posts`
  never overlap, so you can safely concatenate them.
- With the same inputs and no new source data, results are deterministic (cached for 10 minutes).

## 5. Errors

All errors use one shape:

```json
{ "error": { "code": "daily_cap_exceeded", "message": "…", "details": { … }, "request_id": "req_…" } }
```

| HTTP | `code` | Meaning | What an agent should do |
|---|---|---|---|
| 400 | `missing_param` | `product` not supplied | Add `product` and retry. |
| 400 | `invalid_param` | A parameter is out of range / wrong type | Read `details.parameter` and fix it. |
| 401 | `missing_api_key` | No `x-api-key` header | Add the header. |
| 401 | `invalid_api_key` | Key unknown or revoked | Get a new key; do not retry. |
| 429 | `rate_limited` | Per-minute or per-day request limit hit | Wait `details.retry_after_seconds` (or the `Retry-After` header) and retry once. |
| 429 | `daily_cap_exceeded` | The key's $ budget for today is used up | Do **not** retry today. Surface to the operator, or use a different key. `details.resets_at` is the UTC reset time. |
| 500 | `internal_error` | Unexpected failure | Retry once after a few seconds, then report `request_id`. |

Rate-limit state is also visible on every success:
`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `X-Daily-Remaining-USD`.
Read `X-Daily-Remaining-USD` if you are running a long research job and want to avoid a mid-job 429.

## 6. Sandbox mode

```
x-api-key: sk_test_sandbox          # configured by the deployment's SANDBOX_API_KEYS
```

Returns realistic but generated sample mentions (varying by product name), `"sandbox": true`,
`"cost_usd": 0`, no upstream requests. Ideal for: unit tests, prompt development, CI, demos, and
verifying your JSON parsing.

## 7. Partial data & `warnings`

Scrapers and search APIs fail sometimes. Rather than failing the whole call, the API returns whatever
it got plus a warning:

```json
"warnings": [
  { "source": "reddit", "code": "source_degraded",
    "message": "Reddit's own API was unavailable; reddit mentions were recovered through the web search provider instead." }
]
```

Codes you may see: `source_not_configured`, `source_failed`, `source_degraded`, `fallback_failed`,
`no_mentions_found`. `partial: true` means at least one source failed — if `total_mentions` is low,
consider a wider `days` window or a re-run. Always check `warnings` before concluding "no complaints
exist"; `no_mentions_found` with a very specific product name usually means "try a broader name".

## 8. Recipe book

### 8.1 Market research summary (cheapest useful call)

```bash
curl -s "https://YOUR-DEPLOYMENT/v1/mentions?product=protein%20powder&days=90&limit=20" \
  -H "x-api-key: $KEY" | jq '{
    product, period, total_mentions, sentiment_summary,
    top_complaints: [.complaints[].text][0:5],
    top_questions:  [.questions[].text][0:5],
    keywords: [.top_keywords[].keyword]
  }'
```

### 8.2 Ad copy / objections handling

Take `complaints[]` as the objection list, `praise[]` as the value propositions customers actually
articulate, and `top_keywords[]` as the vocabulary to mirror.

### 8.3 Lead generation

`questions[]` is the highest-intent list: people publicly asking about the product are evaluating it
right now. Each item carries `url` and `author`, so you can reply, DM, or route to sales.

### 8.4 Product development

Frequency-count `top_keywords` against complaint text to find the dominant failure mode
("wobble", "motor", "leaks"), then compare `sentiment_summary` across two products to see which
one is losing.

### 8.5 Reddit-only, faster and cheaper

```bash
curl -s "https://YOUR-DEPLOYMENT/v1/mentions?product=Dyson%20V15&source=reddit&days=30&limit=30" \
  -H "x-api-key: $KEY"
```

### 8.6 Agent loop pattern

1. Call `/v1/mentions` with `limit=20` and inspect `total_mentions` + `warnings`.
2. If `total_mentions < 10`, retry once with a broader product name or `days=180`.
3. Cache the result yourself — repeated identical calls are already cached server-side (`cached: true`,
   `cost_usd: 0`), so a re-read is free.

## 9. Account & billing

- `GET /v1/usage` — today's spend, remaining budget, request counts, UTC reset time.
- `GET /v1/receipts?limit=20` — the itemised receipts for your key.

Every call writes exactly one **receipt**: `timestamp`, `product`, `params`, `sources_used`,
`cost_usd`, `duration_ms`, `status` and a `result_summary` (total mentions, sentiment split, counts and
top keywords). Receipts are the billing evidence — you can reconcile a monthly invoice line-by-line,
and you can audit exactly what an agent asked for and what it got back.

Costs per call are small and deterministic (they reflect the upstream API calls made, see
`docs/BILLING.md`). **Cache hits and sandbox calls cost $0 but still produce a receipt.**

## 10. Tool definition for function calling

Drop this into an OpenAI / Anthropic / MCP tool list:

```json
{
  "name": "get_product_mentions",
  "description": "Use this tool when you need real recent online opinions, complaints, questions or reviews about a specific product or brand from the last 3 months. Returns sentiment, categorized complaints/questions/praise, sample posts and top keywords as clean JSON.",
  "parameters": {
    "type": "object",
    "properties": {
      "product": { "type": "string", "description": "Product name or brand, e.g. 'standing desk'." },
      "days": { "type": "integer", "default": 90, "minimum": 1, "maximum": 365 },
      "limit": { "type": "integer", "default": 50, "minimum": 1, "maximum": 200 },
      "source": { "type": "string", "enum": ["all", "reddit", "web", "x"], "default": "all" }
    },
    "required": ["product"]
  }
}
```

## 11. Machine-readable specs

- OpenAPI 3.1: `GET /v1/openapi.json` (or `docs/openapi.yaml` in the repo)
- Source status (which scrapers are configured): `GET /v1/sources`
- Health: `GET /v1/health`
- Human web UI (if the deployment bundles it) and its non-secret bootstrap: `GET /` and `GET /v1/public-config`
