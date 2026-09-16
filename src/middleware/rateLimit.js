import { config } from "../config.js";
import { ApiError, ERROR_CODES } from "../lib/errors.js";
import { getStore } from "../store/index.js";

/**
 * Fixed-window (per UTC minute) rate limit, plus a per-UTC-day request cap.
 * Both live in the store, so they are shared across instances when Redis is
 * configured and per-instance otherwise.
 */
export async function rateLimit(req, res, next) {
  try {
    const record = req.apiKey;
    const store = getStore();
    const now = Date.now();
    const minuteBucket = Math.floor(now / 60000);
    const limit = record.rateLimitPerMinute || config.defaultRateLimitPerMinute;

    const minuteKey = `rl:${record.id}:${minuteBucket}`;
    const used = await store.incrByFloat(minuteKey, 1, { ttl: 120 });

    const remaining = Math.max(0, limit - used);
    const resetEpoch = (minuteBucket + 1) * 60;
    res.set("X-RateLimit-Limit", String(limit));
    res.set("X-RateLimit-Remaining", String(remaining));
    res.set("X-RateLimit-Reset", String(resetEpoch));

    if (used > limit) {
      throw new ApiError(
        429,
        ERROR_CODES.RATE_LIMITED,
        `Rate limit exceeded: ${limit} requests per minute for this key.`,
        {
          limit_per_minute: limit,
          retry_after_seconds: Math.max(1, Math.ceil((resetEpoch * 1000 - now) / 1000)),
          scope: "per-minute",
        },
        { "Retry-After": String(Math.max(1, Math.ceil((resetEpoch * 1000 - now) / 1000))) },
      );
    }

    const day = new Date().toISOString().slice(0, 10);
    const dayKey = `rl:${record.id}:day:${day}`;
    const dayCount = await store.incrByFloat(dayKey, 1, { ttl: 172800 });
    if (config.rateLimitPerDay && dayCount > config.rateLimitPerDay) {
      throw new ApiError(
        429,
        ERROR_CODES.RATE_LIMITED,
        `Daily request limit of ${config.rateLimitPerDay} reached for this key.`,
        {
          limit_per_day: config.rateLimitPerDay,
          requests_today: dayCount,
          scope: "per-day",
          resets_at: `${day}T00:00:00.000Z`,
        },
        { "Retry-After": "3600" },
      );
    }

    next();
  } catch (err) {
    next(err);
  }
}
