import express from "express";
import { newId } from "../config.js";
import { asyncHandler } from "../lib/async.js";
import { validateMentionsQuery } from "../lib/validate.js";
import { authenticate } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { collectMentions } from "../services/orchestrator.js";
import { cacheGet, cacheSet } from "../services/cache.js";
import { estimateMaxCost } from "../services/cost.js";
import { recordReceipt, summarizeResponse } from "../services/receipts.js";
import { addSpend, assertDailyCap, countRequest, dailyCapWarning } from "../services/usage.js";
import { touchKey } from "../services/keys.js";
import { log } from "../logger.js";

export const mentionsRouter = express.Router();

mentionsRouter.get(
  "/mentions",
  authenticate,
  rateLimit,
  asyncHandler(async (req, res) => {
    const startedAt = Date.now();
    const record = req.apiKey;
    const params = validateMentionsQuery(req.query);
    const requestId = req.requestId;
    const receiptId = newId("rcpt");

    // Pre-flight budget gate — bounded by the worst case so a request can
    // never overshoot the key's daily cap.
    const estimatedCost = record.sandbox ? 0 : estimateMaxCost(params.sources);
    const budget = await assertDailyCap(record, { estimatedCostUsd: estimatedCost });
    for (const [k, v] of Object.entries(dailyCapWarning(budget.remainingUsd, budget.dailyCapUsd, budget.spentTodayUsd))) {
      res.set(k, v);
    }

    const cacheable = !record.sandbox;
    const cached = cacheable ? await cacheGet(params) : null;

    let response;
    let costUsd = 0;
    let sourcesUsed = [];
    let isCached = false;

    if (cached) {
      isCached = true;
      response = {
        ...cached,
        cached: true,
        sandbox: false,
        request_id: requestId,
        receipt_id: receiptId,
        cost_usd: 0,
        generated_at: cached.generated_at,
      };
      sourcesUsed = cached.sources_used || [];
    } else {
      const collected = await collectMentions({
        ...params,
        requestId,
        receiptId,
        sandbox: Boolean(record.sandbox),
      });
      response = collected.response;
      costUsd = collected.costUsd;
      sourcesUsed = collected.sourcesUsed;
      if (cacheable) await cacheSet(params, response);
    }

    if (!isCached && costUsd > 0) await addSpend(record.id, costUsd);
    await countRequest(record.id);

    const receipt = await recordReceipt({
      record,
      product: params.product,
      params: { days: params.days, limit: params.limit, source: params.sourceParam, sources: params.sources },
      costUsd: isCached ? 0 : costUsd,
      summary: summarizeResponse(response),
      sandbox: Boolean(record.sandbox),
      requestId,
      receiptId,
      durationMs: Date.now() - startedAt,
      sourcesUsed,
      cached: isCached,
      status: response.total_mentions === 0 && response.warnings.some((w) => w.code === "no_mentions_found") ? "empty" : "ok",
    });

    const updatedRecord = await touchKey(record, { costUsd: isCached ? 0 : costUsd });

    res.set("X-Receipt-Id", receipt.receipt_id);
    res.set("X-Cost-USD", (isCached ? 0 : costUsd).toFixed(6));
    res.set("X-Cached", String(isCached));
    if (record.sandbox) res.set("X-Sandbox", "true");

    log.info("mentions.served", {
      requestId,
      product: params.product,
      days: params.days,
      limit: params.limit,
      sources: sourcesUsed,
      total: response.total_mentions,
      costUsd: isCached ? 0 : costUsd,
      cached: isCached,
      keyId: record.id,
      spendTotalUsd: updatedRecord.totalCostUsd,
      ms: Date.now() - startedAt,
    });

    res.json(response);
  }),
);

/** Convenience: the same aggregation, returned as text for quick eyeballing. */
mentionsRouter.get(
  "/mentions.txt",
  authenticate,
  rateLimit,
  asyncHandler(async (req, res) => {
    const record = req.apiKey;
    const params = validateMentionsQuery(req.query);
    await assertDailyCap(record, { estimatedCostUsd: record.sandbox ? 0 : estimateMaxCost(params.sources) });

    const receiptId = newId("rcpt");
    const { response, costUsd, sourcesUsed } = await collectMentions({
      ...params,
      requestId: req.requestId,
      receiptId,
      sandbox: Boolean(record.sandbox),
    });

    if (costUsd > 0) await addSpend(record.id, costUsd);
    await countRequest(record.id);
    await recordReceipt({
      record,
      product: params.product,
      params: { days: params.days, limit: params.limit, source: params.sourceParam },
      costUsd,
      summary: summarizeResponse(response),
      sandbox: Boolean(record.sandbox),
      requestId: req.requestId,
      receiptId,
      durationMs: 0,
      sourcesUsed,
      cached: false,
    });
    await touchKey(record, { costUsd });

    res.type("text/plain").send(renderText(response));
  }),
);

function renderText(r) {
  const lines = [];
  lines.push(`Product: ${r.product}`);
  lines.push(`Period: ${r.period}`);
  lines.push(`Mentions analysed: ${r.total_mentions}`);
  lines.push(
    `Sentiment: ${r.sentiment_summary.positive}% positive / ${r.sentiment_summary.neutral}% neutral / ${r.sentiment_summary.negative}% negative`,
  );
  lines.push(`Sources: ${r.sources_used.join(", ") || "none"}`);
  lines.push("");

  const section = (title, items) => {
    lines.push(`${title} (${items.length})`);
    if (items.length === 0) lines.push("  — none —");
    for (const item of items) {
      lines.push(`  • [${item.source} ${item.date || "n/a"}] ${item.text}`);
      if (item.url) lines.push(`    ${item.url}`);
    }
    lines.push("");
  };

  section("COMPLAINTS", r.complaints);
  section("QUESTIONS", r.questions);
  section("PRAISE", r.praise);
  section("SAMPLE POSTS", r.sample_posts);

  lines.push(`Top keywords: ${r.top_keywords.map((k) => `${k.keyword} (${k.count})`).join(", ")}`);
  if (r.warnings.length) {
    lines.push("");
    lines.push("Warnings:");
    for (const w of r.warnings) lines.push(`  ! [${w.source}] ${w.message}`);
  }
  lines.push("");
  lines.push(`Receipt: ${r.receipt_id} · cost $${r.cost_usd} · ${r.generated_at}`);
  return lines.join("\n");
}

export { renderText };
