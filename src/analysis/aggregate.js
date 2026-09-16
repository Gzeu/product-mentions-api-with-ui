import { periodLabel } from "../lib/validate.js";
import { extractKeywords, tokenizeProduct } from "./keywords.js";

const SOURCE_LABELS = {
  reddit: "reddit",
  web: "web",
  x: "x",
};

/**
 * Turns raw classified items into the exact response schema agents consume.
 * Nothing here throws on empty input — an empty result is a valid answer.
 */
export function buildResponse({
  product,
  days,
  limit,
  items,
  sourcesUsed,
  warnings = [],
  cached = false,
  sandbox = false,
  requestId,
  receiptId,
  costUsd = 0,
  partial = false,
  now = new Date(),
}) {
  const totalMentions = items.length;

  const thresholds = { positive: 0, neutral: 0, negative: 0 };
  for (const item of items) thresholds[item.sentiment] = (thresholds[item.sentiment] || 0) + 1;

  const complaints = pick(items, "complaint", limit);
  const questions = pick(items, "question", limit);
  const praise = pick(items, "praise", limit);

  const usedIds = new Set([...complaints, ...questions, ...praise].map((i) => i.id));
  const samplePosts = items
    .filter((i) => !usedIds.has(i.id))
    .sort(compareRank)
    .slice(0, limit);

  const keywords = extractKeywords(
    items.map((i) => i.text),
    { limit: 15, productTokens: tokenizeProduct(product) },
  );

  return {
    product,
    period: periodLabel(days),
    days,
    total_mentions: totalMentions,
    sentiment_summary: percentageBreakdown(thresholds),
    complaints: complaints.map(serialize),
    questions: questions.map(serialize),
    praise: praise.map(serialize),
    sample_posts: samplePosts.map(serialize),
    top_keywords: keywords,
    sources_used: [...sourcesUsed],
    // ── extras (stable, documented in docs/SKILL.md + openapi.yaml) ──
    sentiment_counts: thresholds,
    generated_at: now.toISOString(),
    cached,
    partial,
    sandbox,
    request_id: requestId,
    receipt_id: receiptId,
    cost_usd: Number(costUsd.toFixed(6)),
    warnings,
  };
}

function pick(items, category, limit) {
  return items
    .filter((i) => i.category === category)
    .sort(compareRank)
    .slice(0, limit);
}

function serialize(item) {
  return {
    text: item.text,
    source: SOURCE_LABELS[item.source] || item.source,
    date: item.date,
    url: item.url,
    author: item.author ?? null,
    engagement: item.engagement ?? 0,
    sentiment: item.sentiment,
  };
}

/**
 * Relevance ordering: engagement (log-damped) plus a recency boost, then a
 * deterministic tiebreak on url so identical inputs give identical ordering.
 */
function compareRank(a, b) {
  return rank(b) - rank(a) || String(a.url).localeCompare(String(b.url));
}

function rank(item) {
  const engagement = Number(item.engagement) || 0;
  const ageDays = item.ageDays ?? 30;
  const recency = 1 / (1 + ageDays / 30);
  return Math.log1p(Math.max(0, engagement)) + recency * 1.5;
}

/** Percentages as integers that always sum to exactly 100. */
function percentageBreakdown(counts) {
  const total = counts.positive + counts.neutral + counts.negative;
  if (total === 0) return { positive: 0, neutral: 0, negative: 0 };

  const exact = {
    positive: (counts.positive / total) * 100,
    neutral: (counts.neutral / total) * 100,
    negative: (counts.negative / total) * 100,
  };

  const floors = {
    positive: Math.floor(exact.positive),
    neutral: Math.floor(exact.neutral),
    negative: Math.floor(exact.negative),
  };

  let remainder = 100 - (floors.positive + floors.neutral + floors.negative);
  const order = ["positive", "neutral", "negative"].sort(
    (a, b) => (exact[b] - floors[b]) - (exact[a] - floors[a]),
  );
  for (const key of order) {
    if (remainder <= 0) break;
    floors[key] += 1;
    remainder -= 1;
  }

  return floors;
}

export { percentageBreakdown };
