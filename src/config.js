import { createHash, randomBytes } from "node:crypto";

function num(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function bool(value, fallback = false) {
  if (value === undefined || value === null || value === "") return fallback;
  return /^(1|true|yes|on)$/i.test(String(value).trim());
}

function list(value) {
  return String(value || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const isServerless = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY,
);

export const config = {
  env: process.env.NODE_ENV || "development",
  isServerless,
  port: num(process.env.PORT, 8080),
  publicBaseUrl: (process.env.PUBLIC_BASE_URL || "").replace(/\/+$/, ""),
  logLevel: process.env.LOG_LEVEL || "info",

  adminToken: process.env.ADMIN_TOKEN || "",

  apiKeys: list(process.env.API_KEYS),
  sandboxKeys: list(process.env.SANDBOX_API_KEYS).length
    ? list(process.env.SANDBOX_API_KEYS)
    : ["sk_test_sandbox"],

  // Sandbox key advertised to the web UI so first-time visitors get a working
  // (free, sample-data) query out of the box. Empty means "no UI default".
  publicSandboxKey: resolvePublicSandboxKey(),

  defaultDailyCapUsd: num(process.env.DEFAULT_DAILY_CAP_USD, 5),
  defaultRateLimitPerMinute: num(process.env.DEFAULT_RATE_LIMIT_PER_MINUTE, 30),
  rateLimitPerDay: num(process.env.RATE_LIMIT_PER_DAY, 2000),

  cacheTtlSeconds: num(process.env.CACHE_TTL_SECONDS, 600),
  fetchTimeoutMs: num(process.env.FETCH_TIMEOUT_MS, 12000),

  storeDriver: (process.env.STORE_DRIVER || "auto").toLowerCase(),
  dataFile: process.env.DATA_FILE || ".data/store.json",

  upstashUrl: process.env.UPSTASH_REDIS_REST_URL || "",
  upstashToken: process.env.UPSTASH_REDIS_REST_TOKEN || "",
  redisUrl: process.env.REDIS_URL || "",
  redisPrefix: process.env.REDIS_PREFIX || "pmapi:",

  reddit: {
    clientId: process.env.REDDIT_CLIENT_ID || "",
    clientSecret: process.env.REDDIT_CLIENT_SECRET || "",
    username: process.env.REDDIT_USERNAME || "",
    userAgent:
      process.env.REDDIT_USER_AGENT || "product-mentions-aggregator/1.0.0",
  },

  webProvider: (process.env.WEB_PROVIDER || "auto").toLowerCase(),
  tavilyApiKey: process.env.TAVILY_API_KEY || "",
  exaApiKey: process.env.EXA_API_KEY || "",
  serpapiApiKey: process.env.SERPAPI_API_KEY || "",

  twitterBearerToken: process.env.TWITTER_BEARER_TOKEN || "",

  costs: {
    base: num(process.env.COST_BASE, 0.0005),
    reddit: num(process.env.COST_REDDIT, 0.002),
    web: num(process.env.COST_WEB, 0.008),
    twitter: num(process.env.COST_TWITTER, 0.005),
  },
};

function resolvePublicSandboxKey() {
  const explicit = (process.env.PUBLIC_SANDBOX_KEY || "").trim();
  if (explicit) return explicit;
  const sandboxKeys = list(process.env.SANDBOX_API_KEYS).length
    ? list(process.env.SANDBOX_API_KEYS)
    : ["sk_test_sandbox"];
  // Only ever advertise the well-known default sandbox key — a custom secret
  // configured via SANDBOX_API_KEYS is never exposed publicly.
  return sandboxKeys.includes("sk_test_sandbox") ? "sk_test_sandbox" : "";
}

/** Which web provider will actually be used, or null. */
export function resolveWebProvider() {
  const p = config.webProvider;
  if (p === "tavily") return config.tavilyApiKey ? "tavily" : null;
  if (p === "exa") return config.exaApiKey ? "exa" : null;
  if (p === "serpapi") return config.serpapiApiKey ? "serpapi" : null;
  if (config.tavilyApiKey) return "tavily";
  if (config.exaApiKey) return "exa";
  if (config.serpapiApiKey) return "serpapi";
  return null;
}

export function sha256(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

export function newApiKey(sandbox = false) {
  return `pmk_${sandbox ? "test" : "live"}_${randomBytes(18).toString("hex")}`;
}

export function newId(prefix = "id") {
  return `${prefix}_${randomBytes(9).toString("hex")}`;
}
