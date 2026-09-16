import { newId } from "../config.js";
import { getStore } from "../store/index.js";

const MAX_PER_KEY = 500;
const MAX_GLOBAL = 5000;

function receiptKey(keyId) {
  return `receipts:${keyId}`;
}

/**
 * Every successful (and every failed-but-charged) call writes one receipt.
 * A receipt is the unit of billing evidence: who, what, when, how much, and a
 * compact summary of what came back.
 */
export async function recordReceipt({
  record,
  product,
  params,
  costUsd,
  summary,
  sandbox,
  requestId,
  durationMs,
  status = "ok",
  errorCode = null,
  sourcesUsed = [],
  cached = false,
  receiptId = newId("rcpt"),
}) {
  const receipt = {
    receipt_id: receiptId,
    timestamp: new Date().toISOString(),
    key_id: record.id,
    key_name: record.name,
    request_id: requestId,
    product,
    params,
    cost_usd: Number((costUsd || 0).toFixed(6)),
    sources_used: sourcesUsed,
    cached,
    sandbox: Boolean(sandbox),
    status,
    error_code: errorCode,
    duration_ms: durationMs,
    result_summary: summary,
  };

  const store = getStore();
  await store.push(receiptKey(record.id), receipt, { maxLen: MAX_PER_KEY });
  await store.push("receipts:_all", receipt, { maxLen: MAX_GLOBAL });
  return receipt;
}

export async function listReceipts(keyId, { limit = 20 } = {}) {
  const store = getStore();
  const items = await store.range(receiptKey(keyId), { start: 0, end: Math.max(0, limit - 1) });
  return items;
}

export async function listAllReceipts({ limit = 50 } = {}) {
  const store = getStore();
  return store.range("receipts:_all", { start: 0, end: Math.max(0, limit - 1) });
}

export function summarizeResponse(response) {
  return {
    total_mentions: response.total_mentions,
    sentiment_summary: response.sentiment_summary,
    counts: {
      complaints: response.complaints.length,
      questions: response.questions.length,
      praise: response.praise.length,
      sample_posts: response.sample_posts.length,
    },
    top_keywords: response.top_keywords.slice(0, 5).map((k) => k.keyword),
    warnings: response.warnings,
  };
}
