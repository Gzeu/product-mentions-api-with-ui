import { config } from "../config.js";

/**
 * Cost model — what each *upstream request* costs us, in USD. This is what the
 * daily spend cap and the receipts are denominated in.
 *
 * Configured via COST_* env vars so the numbers can be kept in sync with
 * whatever you actually pay (Apify actor runs, Tavily credits, X API tier...).
 */
/** Maps a public source name to its `COST_*` key (the X source is billed as twitter). */
const COST_KEY = { reddit: "reddit", web: "web", x: "twitter", twitter: "twitter" };

export function sourceCost(source) {
  return config.costs[COST_KEY[source] ?? source] ?? 0;
}

export function costFor(sourcesUsed, { extraWebSearches = 0 } = {}) {
  let total = config.costs.base;
  for (const source of sourcesUsed) total += sourceCost(source);
  total += extraWebSearches * config.costs.web;
  return Number(total.toFixed(6));
}

/**
 * Worst-case estimate used for the pre-flight cap check, so a request that
 * fans out to every source cannot slip past a nearly-exhausted budget.
 */
export function estimateMaxCost(sources, { webQueries = 4, redditQueries = 3 } = {}) {
  let total = config.costs.base;
  for (const source of sources) {
    if (source === "reddit") total += config.costs.reddit * (redditQueries + 4);
    else if (source === "web") total += config.costs.web * webQueries;
    else if (source === "x") total += config.costs.twitter;
  }
  return Number(total.toFixed(6));
}

export function costBreakdown(sourcesUsed) {
  return sourcesUsed.map((source) => ({ source, cost_usd: sourceCost(source) }));
}
