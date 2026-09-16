import { config } from "../config.js";
import { request, requestJson } from "../lib/http.js";
import { cleanText, toIsoDate } from "../lib/text.js";

const OAUTH_TOKEN_URL = "https://www.reddit.com/api/v1/access_token";
const OAUTH_API = "https://oauth.reddit.com";
const PUBLIC_API = "https://www.reddit.com";

let tokenCache = { token: null, expiresAt: 0 };

export const redditSource = {
  name: "reddit",
  costKey: "reddit",

  isConfigured() {
    // The public JSON endpoints need no credentials, so this source is always
    // "configured" — OAuth just makes it reliable in production.
    return true;
  },

  usesCredentials() {
    return Boolean(config.reddit.clientId && config.reddit.clientSecret);
  },

  async fetch({ product, days, limit }) {
    const headers = await authHeaders();
    const apiBase = tokenCache.token ? OAUTH_API : PUBLIC_API;
    const timeWindow = timeWindowFor(days);
    const perQuery = Math.max(25, Math.min(100, Math.ceil((limit * 2) / 3)));

    const queries = [
      `"${product}"`,
      `${product} review`,
      `${product} problem OR complaint OR issue`,
    ];

    const settled = await Promise.allSettled(
      queries.map((q) =>
        requestJson(
          `${apiBase}/search.json?q=${encodeURIComponent(q)}&sort=relevance&t=${timeWindow}&limit=${perQuery}&raw_json=1&include_over_18=on`,
          { headers, source: "reddit", retries: 1 },
        ),
      ),
    );

    const firstError = settled.find((s) => s.status === "rejected");
    const posts = [];
    const seen = new Set();

    for (const result of settled) {
      if (result.status !== "fulfilled") continue;
      const children = result.value?.data?.data?.children || [];
      for (const child of children) {
        const d = child?.data;
        if (!d?.id || seen.has(d.id)) continue;
        seen.add(d.id);
        posts.push(d);
      }
    }

    // If every search failed (common with the anonymous endpoint on datacenter
    // IPs), surface a single error so the orchestrator can degrade gracefully.
    if (posts.length === 0 && settled.every((s) => s.status === "rejected")) {
      throw firstError?.reason || new Error("Reddit search failed");
    }

    const cutoff = Date.now() - days * 86400_000;
    const inWindow = posts
      .filter((p) => {
        const created = Number(p.created_utc) * 1000;
        return Number.isFinite(created) && created >= cutoff;
      })
      .sort((a, b) => scoreOf(b) - scoreOf(a));

    const items = inWindow.map((p) => postToItem(p));

    // Expand the liveliest posts into their top comments — that's where the
    // real complaints/questions/praise live.
    const toExpand = inWindow.slice(0, 4);
    const commentResults = await Promise.allSettled(
      toExpand.map((p) =>
        requestJson(`${apiBase}/comments/${p.id}.json?limit=40&sort=top&depth=1&raw_json=1`, {
          headers,
          source: "reddit",
          retries: 0,
          timeoutMs: config.fetchTimeoutMs,
        }),
      ),
    );

    const postIds = new Set(inWindow.map((p) => p.id));
    for (const result of commentResults) {
      if (result.status !== "fulfilled") continue;
      const listing = result.value?.data;
      if (!Array.isArray(listing) || !listing[1]) continue;
      const comments = listing[1]?.data?.children || [];
      for (const c of comments) {
        const d = c?.data;
        if (!d?.body || d.body === "[deleted]" || d.body === "[removed]") continue;
        const created = Number(d.created_utc) * 1000;
        if (!Number.isFinite(created) || created < cutoff) continue;

        const permalink = d.permalink ? `https://www.reddit.com${d.permalink}` : null;
        const parentId = String(d.link_id || "").replace("t3_", "");
        items.push({
          id: `reddit:${d.id}`,
          text: cleanText(d.body),
          source: "reddit",
          date: toIsoDate(d.created_utc),
          url: permalink,
          author: d.author ? `u/${d.author}` : null,
          engagement: Number(d.score) || 0,
          provider: "reddit",
          _contextUrl: postIds.has(parentId)
            ? `https://www.reddit.com${toExpand.find((p) => p.id === parentId)?.permalink || ""}`
            : null,
        });
      }
    }

    return items;
  },
};

function postToItem(p) {
  const body = p.selftext && p.selftext.trim().length > 0 ? p.selftext : "";
  return {
    id: `reddit:${p.id}`,
    text: cleanText(body || p.title),
    source: "reddit",
    date: toIsoDate(p.created_utc),
    url: p.permalink ? `https://www.reddit.com${p.permalink}` : null,
    author: p.author ? `u/${p.author}` : null,
    engagement: scoreOf(p),
    provider: "reddit",
    _title: p.title ? cleanText(p.title, { maxLength: 200 }) : null,
  };
}

function scoreOf(p) {
  return (Number(p.score) || 0) + (Number(p.num_comments) || 0) * 0.7;
}

function timeWindowFor(days) {
  if (days <= 1) return "day";
  if (days <= 7) return "week";
  if (days <= 31) return "month";
  if (days <= 365) return "year";
  return "all";
}

async function authHeaders() {
  const baseHeaders = { "User-Agent": config.reddit.userAgent, Accept: "application/json" };
  if (!redditSource.usesCredentials()) return baseHeaders;

  try {
    const token = await getOAuthToken();
    return { ...baseHeaders, Authorization: `Bearer ${token}` };
  } catch {
    return baseHeaders;
  }
}

async function getOAuthToken() {
  const now = Date.now();
  if (tokenCache.token && tokenCache.expiresAt > now + 30_000) return tokenCache.token;

  const basic = Buffer.from(
    `${config.reddit.clientId}:${config.reddit.clientSecret}`,
  ).toString("base64");

  const res = await request(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": config.reddit.userAgent,
    },
    body: "grant_type=client_credentials",
    source: "reddit-auth",
    retries: 0,
    timeoutMs: 8000,
  });

  const data = JSON.parse(res.text);
  if (!data.access_token) throw new Error("Reddit OAuth did not return an access token");

  tokenCache = {
    token: data.access_token,
    expiresAt: now + (Number(data.expires_in) || 3600) * 1000,
  };
  return tokenCache.token;
}

/** Extra web searches scoped to reddit, used when the Reddit API is blocked. */
export function redditWebQueries(product) {
  return [
    `site:reddit.com ${product} review problems`,
    `site:reddit.com ${product} worth it any good`,
    `site:reddit.com ${product} complaints issues`,
  ];
}
