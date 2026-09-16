/**
 * Canonical OpenAPI 3.1 description (served at GET /v1/openapi.json).
 * docs/openapi.yaml is a human-facing copy of this object — keep them in sync.
 */
import { config } from "../config.js";

const MentionItem = {
  type: "object",
  description: "A single mention. Every array in the response uses this shape.",
  required: ["text", "source", "date", "url"],
  properties: {
    text: { type: "string", description: "Cleaned mention text (HTML stripped, max ~600 chars)." },
    source: { type: "string", enum: ["reddit", "web", "x"], description: "Where the mention came from." },
    date: {
      type: ["string", "null"],
      format: "date-time",
      description: "ISO-8601 publish time, or null when the source does not expose one.",
    },
    url: { type: ["string", "null"], description: "Canonical link to the mention." },
    author: { type: ["string", "null"], description: "u/name on Reddit, hostname on the web, author id on X." },
    engagement: { type: "integer", description: "Upvotes + comments (Reddit), likes + reposts (X), or 0." },
    sentiment: { type: "string", enum: ["positive", "neutral", "negative"] },
  },
};

const ErrorResponse = {
  type: "object",
  required: ["error"],
  properties: {
    error: {
      type: "object",
      required: ["code", "message"],
      properties: {
        code: {
          type: "string",
          enum: [
            "missing_api_key",
            "invalid_api_key",
            "invalid_param",
            "missing_param",
            "rate_limited",
            "daily_cap_exceeded",
            "upstream_error",
            "no_sources_available",
            "not_found",
            "method_not_allowed",
            "admin_disabled",
            "unauthorized_admin",
            "payload_too_large",
            "internal_error",
          ],
        },
        message: { type: "string" },
        details: { type: "object", additionalProperties: true },
        request_id: { type: "string" },
      },
    },
  },
};

const commonErrorResponses = {
  400: { description: "Bad request", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
  401: { description: "Missing or invalid API key", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
  429: { description: "Rate limited or daily spend cap reached", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
  500: { description: "Server error", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
};

export const openapi = {
  openapi: "3.1.0",
  info: {
    title: "Product Mentions Aggregator API",
    version: "1.0.0",
    summary:
      "Real recent online opinions, complaints, questions and reviews about a product or brand.",
    description: [
      "Aggregates recent mentions of a product/brand from Reddit, general web search and (optionally) X,",
      "then returns sentiment, categorized complaints / questions / praise, keywords and sample posts as",
      "clean, predictable JSON.",
      "",
      "Use this tool when you need real recent online opinions, complaints, questions or reviews about a",
      "specific product or brand from the last 3 months.",
      "",
      "Authentication: send your key in the `x-api-key` header. Sandbox keys return deterministic sample",
      "data at zero cost — ideal for building and testing an integration.",
    ].join("\n"),
    license: { name: "MIT" },
  },
  servers: [{ url: config.publicBaseUrl || "http://localhost:8080", description: "This deployment" }],
  tags: [
    { name: "Mentions", description: "Core product-mention aggregation." },
    { name: "Account", description: "Usage, receipts and limits for the calling key." },
    { name: "Admin", description: "Key management. Requires the x-admin-token header." },
    { name: "Meta", description: "Docs and health." },
  ],
  paths: {
    "/v1/mentions": {
      get: {
        tags: ["Mentions"],
        operationId: "getProductMentions",
        summary: "Get recent mentions, sentiment, complaints, questions and praise for a product",
        description:
          "Use this tool when you need real recent online opinions, complaints, questions or reviews about a specific product or brand from the last 3 months.\n\n" +
          "Returns a single flat JSON object. All arrays are always present (possibly empty). No parsing or pagination is required.",
        parameters: [
          {
            name: "product",
            in: "query",
            required: true,
            description: "Product name or brand to research, e.g. `standing desk`, `protein powder`, `Dyson V15`.",
            schema: { type: "string", minLength: 2, maxLength: 140 },
            example: "standing desk",
          },
          {
            name: "days",
            in: "query",
            required: false,
            description: "Look-back window in days. Default 90 (last 3 months).",
            schema: { type: "integer", minimum: 1, maximum: 365, default: 90 },
            example: 90,
          },
          {
            name: "limit",
            in: "query",
            required: false,
            description: "Max items returned per array (complaints, questions, praise, sample_posts). Default 50.",
            schema: { type: "integer", minimum: 1, maximum: 200, default: 50 },
            example: 50,
          },
          {
            name: "source",
            in: "query",
            required: false,
            description: "Which sources to use. Comma-separate to select several. Default `all`.",
            schema: { type: "string", default: "all" },
            examples: { all: { value: "all" }, reddit: { value: "reddit" }, mixed: { value: "reddit,web" } },
          },
        ],
        responses: {
          200: {
            description: "Aggregated mentions. Always a single flat object.",
            headers: {
              "X-Receipt-Id": { schema: { type: "string" }, description: "Billing receipt for this call." },
              "X-Cost-USD": { schema: { type: "string" }, description: "Cost charged for this call (cache hits are 0)." },
              "X-Cached": { schema: { type: "string", enum: ["true", "false"] } },
              "X-Daily-Remaining-USD": { schema: { type: "string" }, description: "Budget left for this key today." },
            },
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MentionsResponse" },
                examples: { default: { $ref: "#/components/examples/MentionsResponseExample" } },
              },
            },
          },
          ...commonErrorResponses,
        },
        "x-use-when":
          "Use this tool when you need real recent online opinions, complaints, questions or reviews about a specific product or brand from the last 3 months.",
      },
    },
    "/v1/mentions.txt": {
      get: {
        tags: ["Mentions"],
        operationId: "getProductMentionsText",
        summary: "Same data as /v1/mentions, rendered as plain text (debugging / human reading)",
        parameters: [
          { name: "product", in: "query", required: true, schema: { type: "string" } },
          { name: "days", in: "query", required: false, schema: { type: "integer", default: 90 } },
          { name: "limit", in: "query", required: false, schema: { type: "integer", default: 50 } },
          { name: "source", in: "query", required: false, schema: { type: "string", default: "all" } },
        ],
        responses: { 200: { description: "Plain-text report", content: { "text/plain": { schema: { type: "string" } } } }, ...commonErrorResponses },
      },
    },
    "/v1/usage": {
      get: {
        tags: ["Account"],
        operationId: "getUsage",
        summary: "Usage and budget status for the calling API key",
        responses: {
          200: {
            description: "Usage summary",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    key_id: { type: "string" },
                    key_name: { type: "string" },
                    sandbox: { type: "boolean" },
                    utc_day: { type: "string" },
                    requests_today: { type: "number" },
                    requests_total: { type: "integer" },
                    spend_today_usd: { type: "number" },
                    spend_total_usd: { type: "number" },
                    daily_cap_usd: { type: ["number", "null"] },
                    remaining_usd: { type: ["number", "null"] },
                    rate_limit_per_minute: { type: "integer" },
                    resets_at: { type: "string", format: "date-time" },
                  },
                },
              },
            },
          },
          ...commonErrorResponses,
        },
      },
    },
    "/v1/receipts": {
      get: {
        tags: ["Account"],
        operationId: "listReceipts",
        summary: "List billing receipts for the calling key",
        parameters: [{ name: "limit", in: "query", schema: { type: "integer", default: 20, maximum: 200 } }],
        responses: {
          200: {
            description: "Receipts, newest first",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    key_id: { type: "string" },
                    count: { type: "integer" },
                    receipts: { type: "array", items: { $ref: "#/components/schemas/Receipt" } },
                  },
                },
              },
            },
          },
          ...commonErrorResponses,
        },
      },
    },
    "/v1/health": {
      get: {
        tags: ["Meta"],
        operationId: "health",
        summary: "Liveness/readiness probe with source configuration status",
        security: [],
        responses: { 200: { description: "Healthy", content: { "application/json": { schema: { type: "object" } } } } },
      },
    },
    "/v1/sources": {
      get: {
        tags: ["Meta"],
        operationId: "sourceStatus",
        summary: "Which data sources are configured on this deployment",
        security: [],
        responses: { 200: { description: "Source status", content: { "application/json": { schema: { type: "object" } } } } },
      },
    },
    "/v1/public-config": {
      get: {
        tags: ["Meta"],
        operationId: "publicConfig",
        summary: "Non-secret bootstrap info for the bundled web UI (sandbox key, limits, links)",
        security: [],
        responses: { 200: { description: "Public config", content: { "application/json": { schema: { type: "object" } } } } },
      },
    },
    "/v1/openapi.json": {
      get: {
        tags: ["Meta"],
        operationId: "openapi",
        summary: "This OpenAPI document",
        security: [],
        responses: { 200: { description: "OpenAPI 3.1 JSON", content: { "application/json": { schema: { type: "object" } } } } },
      },
    },
    "/v1/skill.md": {
      get: {
        tags: ["Meta"],
        operationId: "skillDoc",
        summary: "Agent skill document (markdown) — read this to learn how to call the API",
        security: [],
        responses: { 200: { description: "Markdown", content: { "text/markdown": { schema: { type: "string" } } } } },
      },
    },
    "/admin/keys": {
      post: {
        tags: ["Admin"],
        operationId: "createKey",
        summary: "Create a new API key with a daily spend cap",
        security: [{ adminToken: [] }],
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string", example: "acme-market-research" },
                  daily_cap_usd: { type: ["number", "null"], example: 5, description: "null = unlimited" },
                  rate_limit_per_minute: { type: "integer", example: 30 },
                  sandbox: { type: "boolean", example: false },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "Key created (api_key is shown once)", content: { "application/json": { schema: { type: "object" } } } },
          ...commonErrorResponses,
        },
      },
      get: {
        tags: ["Admin"],
        operationId: "listKeys",
        summary: "List API keys (masked)",
        security: [{ adminToken: [] }],
        responses: { 200: { description: "Keys", content: { "application/json": { schema: { type: "object" } } } }, ...commonErrorResponses },
      },
    },
    "/admin/keys/{id}": {
      get: {
        tags: ["Admin"],
        operationId: "getKey",
        summary: "Get one key with its usage",
        security: [{ adminToken: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Key + usage", content: { "application/json": { schema: { type: "object" } } } }, ...commonErrorResponses },
      },
      patch: {
        tags: ["Admin"],
        operationId: "updateKey",
        summary: "Update a key's cap, rate limit, name or enabled flag",
        security: [{ adminToken: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  daily_cap_usd: { type: ["number", "null"] },
                  rate_limit_per_minute: { type: "integer" },
                  enabled: { type: "boolean" },
                },
              },
            },
          },
        },
        responses: { 200: { description: "Updated key", content: { "application/json": { schema: { type: "object" } } } }, ...commonErrorResponses },
      },
      delete: {
        tags: ["Admin"],
        operationId: "revokeKey",
        summary: "Revoke a key",
        security: [{ adminToken: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Revoked", content: { "application/json": { schema: { type: "object" } } } }, ...commonErrorResponses },
      },
    },
    "/admin/receipts": {
      get: {
        tags: ["Admin"],
        operationId: "listAllReceipts",
        summary: "Recent receipts across all keys",
        security: [{ adminToken: [] }],
        parameters: [{ name: "limit", in: "query", schema: { type: "integer", default: 50 } }],
        responses: { 200: { description: "Receipts", content: { "application/json": { schema: { type: "object" } } } }, ...commonErrorResponses },
      },
    },
  },
  components: {
    securitySchemes: {
      apiKey: { type: "apiKey", in: "header", name: "x-api-key" },
      adminToken: { type: "apiKey", in: "header", name: "x-admin-token" },
    },
    schemas: {
      MentionItem,
      Error: ErrorResponse,
      Receipt: {
        type: "object",
        properties: {
          receipt_id: { type: "string" },
          timestamp: { type: "string", format: "date-time" },
          key_id: { type: "string" },
          request_id: { type: "string" },
          product: { type: "string" },
          params: { type: "object" },
          cost_usd: { type: "number" },
          sources_used: { type: "array", items: { type: "string" } },
          cached: { type: "boolean" },
          sandbox: { type: "boolean" },
          status: { type: "string", enum: ["ok", "empty", "error"] },
          duration_ms: { type: "integer" },
          result_summary: {
            type: "object",
            properties: {
              total_mentions: { type: "integer" },
              sentiment_summary: { type: "object" },
              counts: { type: "object" },
              top_keywords: { type: "array", items: { type: "string" } },
            },
          },
        },
      },
      MentionsResponse: {
        type: "object",
        required: [
          "product",
          "period",
          "total_mentions",
          "sentiment_summary",
          "complaints",
          "questions",
          "praise",
          "sample_posts",
          "top_keywords",
          "sources_used",
        ],
        properties: {
          product: { type: "string" },
          period: { type: "string", example: "last 90 days" },
          days: { type: "integer", example: 90 },
          total_mentions: { type: "integer", description: "How many mentions were analysed (not the count of returned items)." },
          sentiment_summary: {
            type: "object",
            description: "Integer percentages that always sum to 100.",
            required: ["positive", "neutral", "negative"],
            properties: {
              positive: { type: "integer", minimum: 0, maximum: 100 },
              neutral: { type: "integer", minimum: 0, maximum: 100 },
              negative: { type: "integer", minimum: 0, maximum: 100 },
            },
          },
          complaints: { type: "array", items: MentionItem, description: "Negative mentions / defect & service complaints." },
          questions: { type: "array", items: MentionItem, description: "Buying-intent and support questions." },
          praise: { type: "array", items: MentionItem, description: "Positive mentions and recommendations." },
          sample_posts: {
            type: "array",
            items: MentionItem,
            description: "Highest-engagement remaining mentions not already listed above (never duplicates).",
          },
          top_keywords: {
            type: "array",
            description: "Ranked unigrams/bigrams from the mention corpus.",
            items: {
              type: "object",
              required: ["keyword", "count"],
              properties: { keyword: { type: "string" }, count: { type: "integer" } },
            },
          },
          sources_used: { type: "array", items: { type: "string", enum: ["reddit", "web", "x"] } },
          sentiment_counts: {
            type: "object",
            description: "Raw counts backing sentiment_summary.",
            properties: { positive: { type: "integer" }, neutral: { type: "integer" }, negative: { type: "integer" } },
          },
          generated_at: { type: "string", format: "date-time" },
          cached: { type: "boolean" },
          partial: { type: "boolean", description: "True when one or more requested sources failed." },
          sandbox: { type: "boolean" },
          request_id: { type: "string" },
          receipt_id: { type: "string" },
          cost_usd: { type: "number" },
          warnings: {
            type: "array",
            description: "Non-fatal issues (a source was down, nothing found, etc.). Always present.",
            items: {
              type: "object",
              properties: {
                source: { type: "string" },
                code: { type: "string" },
                message: { type: "string" },
              },
            },
          },
        },
      },
    },
    examples: {
      MentionsResponseExample: {
        summary: "Canonical response for product=standing desk",
        value: {
          product: "standing desk",
          period: "last 90 days",
          days: 90,
          total_mentions: 128,
          sentiment_summary: { positive: 58, neutral: 27, negative: 15 },
          complaints: [
            {
              text: "The motor on this standing desk gave out after about three months of daily use.",
              source: "reddit",
              date: "2026-07-02T14:11:00.000Z",
              url: "https://www.reddit.com/r/StandingDesk/comments/abc123/example/",
              author: "u/example_user",
              engagement: 214,
              sentiment: "negative",
            },
          ],
          questions: [
            {
              text: "Does anyone know if this standing desk wobbles at full height? Hard to tell from the reviews.",
              source: "web",
              date: "2026-08-14T09:20:00.000Z",
              url: "https://example.com/forum/standing-desk-wobble",
              author: "example.com",
              engagement: 0,
              sentiment: "neutral",
            },
          ],
          praise: [
            {
              text: "Two years in and the standing desk is still rock solid. Worth every penny.",
              source: "reddit",
              date: "2026-06-28T18:02:00.000Z",
              url: "https://www.reddit.com/r/BuyItForLife/comments/def456/example/",
              author: "u/another_user",
              engagement: 512,
              sentiment: "positive",
            },
          ],
          sample_posts: [
            {
              text: "Comparing the mid-range standing desks now that the prices dropped.",
              source: "web",
              date: "2026-08-30T07:45:00.000Z",
              url: "https://example.com/blog/standing-desk-roundup",
              author: "example.com",
              engagement: 0,
              sentiment: "neutral",
            },
          ],
          top_keywords: [
            { keyword: "wobble", count: 31 },
            { keyword: "motor", count: 22 },
            { keyword: "assembly", count: 18 },
          ],
          sources_used: ["reddit", "web"],
          sentiment_counts: { positive: 74, neutral: 35, negative: 19 },
          generated_at: "2026-09-16T10:00:00.000Z",
          cached: false,
          partial: false,
          sandbox: false,
          request_id: "req_1f2e3d4c5b6a",
          receipt_id: "rcpt_9a8b7c6d5e4f",
          cost_usd: 0.0185,
          warnings: [],
        },
      },
    },
  },
  security: [{ apiKey: [] }],
};
