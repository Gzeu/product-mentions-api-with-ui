import express from "express";
import { config } from "../config.js";
import { openapi } from "../docs/openapi.js";
import { skillMarkdown } from "../docs/skill.js";
import { sourceStatus } from "../sources/index.js";
import { getStore } from "../store/index.js";
import { asyncHandler } from "../lib/async.js";
import { SENTIMENT_LEXICON_SIZE } from "../analysis/sentiment.js";

export const metaRouter = express.Router();

export function rootHandler(req, res) {
  res.json({
    name: "Product Mentions Aggregator API",
    version: "1.0.0",
    use_when:
      "Use this tool when you need real recent online opinions, complaints, questions or reviews about a specific product or brand from the last 3 months.",
    endpoints: {
      mentions: "GET /v1/mentions?product=<name>&days=90&limit=50&source=all",
      mentions_text: "GET /v1/mentions.txt?product=<name>",
      usage: "GET /v1/usage",
      receipts: "GET /v1/receipts",
      health: "GET /v1/health",
      sources: "GET /v1/sources",
      openapi: "GET /v1/openapi.json",
      skill: "GET /v1/skill.md",
    },
    auth: "Send your key in the x-api-key header.",
    ui: "/ — a web interface for this API (if bundled in this deployment).",
    docs: { skill_markdown: "/v1/skill.md", openapi: "/v1/openapi.json" },
  });
}

metaRouter.get("/", rootHandler);

/**
 * Non-secret bootstrap info for the bundled web UI (public/, served at `/`).
 * Never contains a live key: only the documented sandbox key, and only when
 * it is the well-known default.
 */
metaRouter.get("/public-config", (req, res) => {
  const sources = sourceStatus();
  res.json({
    name: "Product Mentions Aggregator API",
    version: "1.0.0",
    api_key_header: "x-api-key",
    sandbox_available: config.sandboxKeys.length > 0,
    default_sandbox_key: config.publicSandboxKey,
    sources_configured: Object.entries(sources)
      .filter(([, s]) => s.configured)
      .map(([key]) => key),
    max_days: 365,
    max_limit: 100,
    cache_ttl_seconds: config.cacheTtlSeconds,
    links: {
      mentions: "/v1/mentions?product=<name>&days=90&limit=50&source=all",
      usage: "/v1/usage",
      receipts: "/v1/receipts",
      health: "/v1/health",
      sources: "/v1/sources",
      openapi: "/v1/openapi.json",
      skill: "/v1/skill.md",
    },
  });
});

metaRouter.get(
  "/health",
  asyncHandler(async (req, res) => {
    const store = getStore();
    const health = await store.health();
    const sources = sourceStatus();
    const ok = health.ok && (sources.reddit.configured || sources.web.configured || sources.x.configured);
    res.status(ok ? 200 : 503).json({
      status: ok ? "ok" : "degraded",
      version: "1.0.0",
      uptime_seconds: Math.round(process.uptime()),
      store: health,
      sources,
      cache_ttl_seconds: config.cacheTtlSeconds,
      sentiment_lexicon_terms: SENTIMENT_LEXICON_SIZE,
      timestamp: new Date().toISOString(),
    });
  }),
);

metaRouter.get("/sources", (req, res) => {
  res.json({ sources: sourceStatus(), cost_model_usd: config.costs });
});

metaRouter.get("/openapi.json", (req, res) => {
  res.json(openapi);
});

metaRouter.get("/skill.md", (req, res) => {
  res.type("text/markdown").send(skillMarkdown);
});

export const skillDoc = skillMarkdown;
