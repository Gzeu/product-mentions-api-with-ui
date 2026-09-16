# How billing & receipts work

## The unit of billing

One **successful API call = one receipt**. A receipt is written after the response is built, and it
records:

| field | meaning |
|---|---|
| `receipt_id` | Unique id, also returned in the `X-Receipt-Id` header and in the response body. |
| `timestamp` | When the call was served (UTC). |
| `key_id`, `key_name` | Which API key was billed. |
| `request_id` | Correlates with the server logs and with `X-Request-Id`. |
| `product`, `params` | Exactly what was asked for (`days`, `limit`, `source`). |
| `sources_used`, `cached`, `sandbox` | How the answer was produced. |
| `cost_usd` | What this call cost the account. |
| `duration_ms`, `status` | `ok`, `empty` (nothing found) or `error`. |
| `result_summary` | `total_mentions`, `sentiment_summary`, per-array counts, top 5 keywords, warnings. |

Read them with `GET /v1/receipts` (your key) or `GET /admin/receipts` (operator, all keys).

## How cost is computed

Cost tracks the **upstream API calls** the request actually caused, not a flat per-call fee, so a
cached or sandbox call is genuinely free:

```
cost = COST_BASE
     + COST_REDDIT  × (search requests + comment expansions)
     + COST_WEB     × (web search queries)
     + COST_TWITTER × 1
```

with the `COST_*` variables in `.env` — set them to your real per-request prices (Tavily credits,
Apify actor runs, X API tier, …). Defaults are deliberately tiny:

| variable | default | note |
|---|---|---|
| `COST_BASE` | `$0.0005` | fixed per request |
| `COST_REDDIT` | `$0.002` | free if you run OAuth; raise it if you pay an Apify actor |
| `COST_WEB` | `$0.008` | typical Tavily/Exa search |
| `COST_TWITTER` | `$0.005` | only when `TWITTER_BEARER_TOKEN` is set |

A typical `source=all`, `limit=50` call is roughly **$0.03–0.06**.

## Cache, sandbox and failures

- **Cache hit** (`cached: true`): identical `product`+`days`+`limit`+`source` within
  `CACHE_TTL_SECONDS` (default 10 min) → `cost_usd: 0`, but still receipted so you can see the demand.
- **Sandbox key**: deterministic sample data, no upstream calls → `cost_usd: 0`, receipt written.
- **Source failure**: you are charged only for the sources that actually ran (`sources_used`), the
  response is flagged `partial: true`, and a `warning` explains what failed. A request that fails
  *before* any scraping (invalid params, bad key, rate limit, cap) never produces a charge.

## Daily caps

Each key has `daily_cap_usd` (set at creation, editable via `PATCH /admin/keys/:id`). Before any
scraping, the API checks `spent_today + worst_case_estimate ≤ cap`. If the request could overshoot,
it is refused with:

```json
{
  "error": {
    "code": "daily_cap_exceeded",
    "message": "Daily spend cap of $5 would be exceeded by this request (~$0.0515). Resets at 00:00 UTC.",
    "details": {
      "daily_cap_usd": 5,
      "spent_today_usd": 4.99,
      "remaining_usd": 0.01,
      "estimated_cost_usd": 0.0515,
      "resets_at": "2026-09-17T00:00:00.000Z"
    }
  }
}
```

This is a **pre-flight** check, so a nearly-exhausted key can never burn one last expensive call.
Counters live in the store under `spend:<key_id>:<YYYY-MM-DD>` with a 48h TTL — the cap is a *UTC
calendar day* cap, and `GET /v1/usage` reports `spend_today_usd`, `remaining_usd` and `resets_at`.
`X-Daily-Remaining-USD` is returned on every successful response so an agent can self-throttle.

## Reconciling an invoice

1. `GET /admin/receipts?limit=500` (or pull from Redis: `LRANGE pmapi:receipts:_all 0 -1`).
2. Sum `cost_usd` per `key_id` per UTC day.
3. Compare against the upstream provider invoices; `sources_used` and `params` tell you which
   provider line each request landed in.

Receipts are stored newest-first, capped at the last 500 per key and 5000 globally (both configurable
in `src/services/receipts.js`). They are **not** the source of truth for money in flight — that is the
`spend:` counter — but they are the audit trail: what an agent asked, when, and what came back.

## Rate limits vs spend caps

They are independent:

| control | scope | exceeded ⇒ |
|---|---|---|
| `RATE_LIMIT_PER_MINUTE` / key | requests per minute | `429 rate_limited` |
| `RATE_LIMIT_PER_DAY` / deployment | requests per day per key | `429 rate_limited` |
| `daily_cap_usd` / key | dollars per UTC day | `429 daily_cap_exceeded` |

A key can hit either one first; both return a machine-readable `retry_after_seconds` / `resets_at`.
