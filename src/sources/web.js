import { resolveWebProvider } from "../config.js";
import { exaSource } from "./exa.js";
import { serpapiSource } from "./serpapi.js";
import { tavilySource } from "./tavily.js";

const PROVIDERS = { tavily: tavilySource, exa: exaSource, serpapi: serpapiSource };

export function activeWebProvider() {
  const name = resolveWebProvider();
  return name ? PROVIDERS[name] : null;
}

export function webQueries(product) {
  return [
    `${product} review`,
    `${product} complaints problems issues`,
    `${product} worth it experience`,
    `${product} alternatives comparison`,
  ];
}

/**
 * Runs a batch of queries through the active web provider.
 * Returns { items, provider } — never throws unless every query failed.
 */
export async function webSearchAll({ queries, days, maxResults = 8, tag = "web" }) {
  const provider = activeWebProvider();
  if (!provider) throw new Error("No web search provider configured");

  const settled = await Promise.allSettled(
    queries.map((query) => provider.search({ query, days, maxResults, tag })),
  );

  const items = [];
  let lastError = null;
  let successes = 0;

  for (const result of settled) {
    if (result.status === "fulfilled") {
      successes++;
      items.push(...result.value);
    } else {
      lastError = result.reason;
    }
  }

  if (successes === 0) throw lastError || new Error("Web search failed");

  return { items, provider: provider.provider };
}

export const webSource = {
  name: "web",
  costKey: "web",

  isConfigured() {
    return Boolean(activeWebProvider());
  },

  async fetch({ product, days, limit }) {
    const { items } = await webSearchAll({
      queries: webQueries(product),
      days,
      maxResults: Math.min(12, Math.max(5, Math.ceil(limit / 4))),
      tag: "web",
    });
    return items;
  },
};
