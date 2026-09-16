import { ApiError, ERROR_CODES } from "../lib/errors.js";
import { getStore } from "../store/index.js";

const SPEND_TTL_SECONDS = 60 * 60 * 48;
const REQUEST_TTL_SECONDS = 60 * 60 * 48;

export function utcDayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function spendKey(keyId, day = utcDayKey()) {
  return `spend:${keyId}:${day}`;
}
function requestsKey(keyId, day = utcDayKey()) {
  return `reqs:${keyId}:${day}`;
}

export async function getSpendToday(keyId) {
  const store = getStore();
  return Number(await store.get(spendKey(keyId))) || 0;
}

export async function getRequestsToday(keyId) {
  const store = getStore();
  return Number(await store.get(requestsKey(keyId))) || 0;
}

export async function addSpend(keyId, amountUsd) {
  if (!amountUsd) return getSpendToday(keyId);
  const store = getStore();
  return store.incrByFloat(spendKey(keyId), amountUsd, { ttl: SPEND_TTL_SECONDS });
}

export async function countRequest(keyId) {
  const store = getStore();
  return store.incrByFloat(requestsKey(keyId), 1, { ttl: REQUEST_TTL_SECONDS });
}

export function nextUtcMidnight() {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0));
  return next.toISOString();
}

/**
 * Blocks the request if the key is already at/over its daily cap. Called
 * BEFORE any scraping so a capped key never burns upstream cost.
 */
export async function assertDailyCap(record, { estimatedCostUsd = 0 } = {}) {
  if (record.dailyCapUsd === null || record.dailyCapUsd === undefined) {
    return { spentTodayUsd: 0, dailyCapUsd: null, remainingUsd: null, estimatedCostUsd };
  }

  const spentTodayUsd = await getSpendToday(record.id);
  const remainingUsd = Number((record.dailyCapUsd - spentTodayUsd).toFixed(6));

  if (remainingUsd < estimatedCostUsd) {
    throw new ApiError(
      429,
      ERROR_CODES.DAILY_CAP_EXCEEDED,
      `Daily spend cap of $${record.dailyCapUsd} would be exceeded by this request (~$${estimatedCostUsd.toFixed(
        4,
      )}). Resets at 00:00 UTC.`,
      {
        daily_cap_usd: record.dailyCapUsd,
        spent_today_usd: Number(spentTodayUsd.toFixed(6)),
        remaining_usd: Math.max(0, remainingUsd),
        estimated_cost_usd: estimatedCostUsd,
        resets_at: nextUtcMidnight(),
        admin_hint:
          "Raise the cap with PATCH /admin/keys/:id, or create a key with a higher cap via scripts/create-key.js.",
      },
      { "Retry-After": "3600", "X-RateLimit-Cap-Reset": nextUtcMidnight() },
    );
  }

  return { spentTodayUsd, dailyCapUsd: record.dailyCapUsd, remainingUsd, estimatedCostUsd };
}

export function dailyCapWarning(remainingUsd, capUsd, spentTodayUsd) {
  const out = {
    "X-Daily-Spend-USD": spentTodayUsd.toFixed(6),
  };
  if (capUsd !== null && capUsd !== undefined) {
    out["X-Daily-Cap-USD"] = String(capUsd);
    out["X-Daily-Remaining-USD"] = remainingUsd.toFixed(6);
  }
  return out;
}

export async function usageSummary(record) {
  const spentTodayUsd = await getSpendToday(record.id);
  const requestsToday = await getRequestsToday(record.id);
  return {
    key_id: record.id,
    key_name: record.name,
    sandbox: record.sandbox,
    utc_day: utcDayKey(),
    requests_today: requestsToday,
    requests_total: record.totalRequests || 0,
    spend_today_usd: Number(spentTodayUsd.toFixed(6)),
    spend_total_usd: Number((record.totalCostUsd || 0).toFixed(6)),
    daily_cap_usd: record.dailyCapUsd,
    remaining_usd:
      record.dailyCapUsd === null || record.dailyCapUsd === undefined
        ? null
        : Number((record.dailyCapUsd - spentTodayUsd).toFixed(6)),
    rate_limit_per_minute: record.rateLimitPerMinute,
    resets_at: nextUtcMidnight(),
  };
}
