import { analyzeSentiment } from "../analysis/sentiment.js";
import { classifyMention } from "../analysis/classify.js";
import { buildResponse } from "../analysis/aggregate.js";
import { dedupeKey, isLikelySpam, cleanText, normalizeWhitespace } from "../lib/text.js";
import { tokenizeProduct } from "../analysis/keywords.js";
import { SOURCES, activeWebProvider } from "../sources/index.js";
import { buildSandboxItems } from "../sources/sandbox.js";
import { webSearchAll } from "../sources/web.js";
import { redditWebQueries } from "../sources/reddit.js";
import { costFor } from "./cost.js";

const MAX_ITEMS_ANALYZED = 600;

/**
 * Fan-out → normalize → dedupe → classify → aggregate.
 * Never throws for an upstream outage: sources that fail are reported in
 * `warnings` and the response is marked `partial: true`.
 */
export async function collectMentions({
  product,
  days,
  limit,
  sources,
  requestId,
  receiptId,
  sandbox = false,
  cached = false,
}) {
  if (sandbox) {
    const items = normalizeItems(buildSandboxItems({ product, days, limit }), { product, days });
    const response = buildResponse({
      product,
      days,
      limit,
      items,
      sourcesUsed: [...new Set(items.map((i) => i.source))],
      warnings: [],
      cached,
      sandbox: true,
      requestId,
      receiptId,
      costUsd: 0,
    });
    return { response, sourcesUsed: response.sources_used, costUsd: 0, warnings: [] };
  }

  const warnings = [];
  const successes = [];
  const sourcesUsed = new Set();

  const tasks = [];
  for (const source of sources) {
    const impl = SOURCES[source];
    if (!impl) continue;

    if (!impl.isConfigured()) {
      warnings.push({
        source,
        code: "source_not_configured",
        message: `The "${source}" source is not enabled on this deployment.`,
      });
      continue;
    }
    tasks.push({ source, impl });
  }

  const settled = await Promise.allSettled(
    tasks.map(({ impl }) => impl.fetch({ product, days, limit })),
  );

  settled.forEach((result, index) => {
    const { source } = tasks[index];
    if (result.status === "fulfilled") {
      successes.push(...result.value);
      sourcesUsed.add(source);
    } else {
      warnings.push({
        source,
        code: "source_failed",
        message: `The "${source}" source failed: ${result.reason?.message || "unknown error"}`,
      });
    }
  });

  // Reddit frequently blocks anonymous requests from datacenter IPs. If that
  // happened and a web provider is available, recover via site:reddit.com.
  const redditFailed = warnings.some((w) => w.source === "reddit" && w.code === "source_failed");
  const redditRequested = sources.includes("reddit");
  const webProvider = activeWebProvider();

  if (redditRequested && redditFailed && webProvider) {
    try {
      const { items } = await webSearchAll({
        queries: redditWebQueries(product),
        days,
        maxResults: Math.min(10, Math.max(5, Math.ceil(limit / 4))),
        tag: "reddit",
      });
      successes.push(...items);
      sourcesUsed.add("reddit");
      const idx = warnings.findIndex((w) => w.source === "reddit" && w.code === "source_failed");
      if (idx >= 0) {
        warnings[idx] = {
          source: "reddit",
          code: "source_degraded",
          message:
            "Reddit's own API was unavailable; reddit mentions were recovered through the web search provider instead.",
        };
      }
    } catch (err) {
      warnings.push({
        source: "reddit",
        code: "fallback_failed",
        message: `Reddit fallback via web search also failed: ${err.message}`,
      });
    }
  }

  const items = normalizeItems(successes, { product, days });

  if (items.length === 0) {
    warnings.push({
      source: "all",
      code: "no_mentions_found",
      message: `No recent mentions of "${product}" were found in the requested window. Try a shorter/broader product name, or increase days.`,
    });
  }

  const multiSource = sources.length > 1;
  const effectiveSources = multiSource && sourcesUsed.size === 0 ? [] : [...sourcesUsed];
  const costUsd = costFor(effectiveSources, {
    extraWebSearches: redditFailed && sourcesUsed.has("reddit") && !sources.includes("web") ? 1 : 0,
  });

  const response = buildResponse({
    product,
    days,
    limit,
    items,
    sourcesUsed: effectiveSources,
    warnings,
    cached,
    sandbox: false,
    partial: warnings.some((w) => w.code === "source_failed" || w.code === "source_degraded"),
    requestId,
    receiptId,
    costUsd,
  });

  return { response, sourcesUsed: effectiveSources, costUsd, warnings };
}

/** Normalizes, filters and classifies raw source items. Exported for tests. */
export function normalizeItems(rawItems, { product, days, now = Date.now() } = {}) {
  const productTokens = tokenizeProduct(product);
  const productLower = product.toLowerCase();
  const cutoff = now - days * 86400_000;
  const seenIds = new Set();
  const seenKeys = new Set();
  const out = [];

  for (const raw of rawItems) {
    if (!raw || !raw.text) continue;

    const title = raw._title ? normalizeWhitespace(raw._title) : "";
    let text = normalizeWhitespace(raw.text);
    if (title && !text.toLowerCase().startsWith(title.toLowerCase().slice(0, 40))) {
      text = `${title} — ${text}`;
    }
    text = cleanText(text, { maxLength: 600 });

    if (!text || isLikelySpam(text)) continue;

    const id = raw.id || dedupeKey({ url: raw.url, text });
    if (seenIds.has(id)) continue;

    const key = dedupeKey({ url: raw.url, text });
    if (seenKeys.has(key)) continue;

    const date = raw.date || null;
    if (date) {
      const ts = Date.parse(date);
      if (Number.isFinite(ts) && ts < cutoff) continue;
    }

    if (!isRelevant(text, productLower, productTokens)) continue;

    seenIds.add(id);
    seenKeys.add(key);

    const sentiment = analyzeSentiment(text);
    const { category, isQuestion } = classifyMention(text, sentiment);

    const ageDays = date ? Math.max(0, (now - Date.parse(date)) / 86400_000) : days / 2;

    out.push({
      id,
      text,
      source: raw.source,
      date,
      url: raw.url || null,
      author: raw.author ?? null,
      engagement: Number(raw.engagement) || 0,
      provider: raw.provider || raw.source,
      sentiment: sentiment.label,
      sentiment_score: sentiment.score,
      category,
      is_question: isQuestion,
      ageDays,
    });
  }

  if (out.length > MAX_ITEMS_ANALYZED) {
    out.sort((a, b) => b.engagement - a.engagement || a.ageDays - b.ageDays);
    out.length = MAX_ITEMS_ANALYZED;
  }

  return out;
}

/**
 * Keeps an item only if it actually talks about the product: the full product
 * phrase, or enough of its significant tokens.
 */
export function isRelevant(text, productLower, productTokens) {
  const haystack = text.toLowerCase();
  if (haystack.includes(productLower)) return true;
  if (productTokens.length === 0) return true;
  const hits = productTokens.filter((t) => haystack.includes(t)).length;
  const needed = productTokens.length === 1 ? 1 : Math.ceil(productTokens.length / 2);
  return hits >= needed;
}
