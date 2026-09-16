import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.NODE_ENV = "test";
process.env.STORE_DRIVER = "memory";
process.env.ADMIN_TOKEN = "test-admin-token";
process.env.API_KEYS = "sk_test_live_capped:test-capped:0.000001:1000";
process.env.SANDBOX_API_KEYS = "sk_test_sandbox";
process.env.DEFAULT_DAILY_CAP_USD = "5";
process.env.LOG_LEVEL = "silent";

const { createApp } = await import("../src/app.js");
const { closeStore } = await import("../src/store/index.js");

let server;
let base;

before(async () => {
  const app = await createApp();
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await closeStore();
});

const get = (path, headers = {}) => fetch(`${base}${path}`, { headers });

test("GET /v1 returns the endpoint map", async () => {
  const res = await get("/v1");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(body.endpoints.mentions);
});

test("GET / serves the bundled web UI", async () => {
  const res = await get("/");
  assert.equal(res.status, 200);
  assert.ok(res.headers.get("content-type").includes("text/html"));
  const html = await res.text();
  assert.match(html, /Product Mentions/);
  assert.match(html, /app\.js/);
});

test("GET /v1/public-config advertises the sandbox key and limits", async () => {
  const res = await get("/v1/public-config");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.default_sandbox_key, "sk_test_sandbox");
  assert.equal(body.api_key_header, "x-api-key");
  assert.equal(body.max_limit, 100);
  assert.ok(!JSON.stringify(body).includes("sk_test_live_capped"), "live keys must never be exposed");
});

test("health reports a healthy store", async () => {
  const res = await get("/v1/health");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, "ok");
  assert.equal(body.store.driver, "memory");
});

test("mentions without a key is a clear 401", async () => {
  const res = await get("/v1/mentions?product=standing%20desk");
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.error.code, "missing_api_key");
  assert.ok(body.error.request_id);
});

test("mentions with an unknown key is a 401", async () => {
  const res = await get("/v1/mentions?product=standing%20desk", { "x-api-key": "nope" });
  assert.equal(res.status, 401);
  assert.equal((await res.json()).error.code, "invalid_api_key");
});

test("missing product is a 400 with a parameter hint", async () => {
  const res = await get("/v1/mentions", { "x-api-key": "sk_test_sandbox" });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error.code, "missing_param");
  assert.equal(body.error.details.parameter, "product");
});

test("invalid source is a 400", async () => {
  const res = await get("/v1/mentions?product=x&source=tiktok", { "x-api-key": "sk_test_sandbox" });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, "invalid_param");
});

test("sandbox key returns the full schema with no cost", async () => {
  const res = await get("/v1/mentions?product=standing%20desk&days=90&limit=10", {
    "x-api-key": "sk_test_sandbox",
  });
  assert.equal(res.status, 200);

  const body = await res.json();
  assert.equal(body.product, "standing desk");
  assert.equal(body.period, "last 90 days");
  assert.equal(body.sandbox, true);
  assert.equal(body.cost_usd, 0);
  assert.ok(body.total_mentions > 0);
  assert.ok(Array.isArray(body.complaints) && Array.isArray(body.questions) && Array.isArray(body.praise));
  assert.ok(Array.isArray(body.sample_posts) && Array.isArray(body.top_keywords));
  assert.equal(body.sentiment_summary.positive + body.sentiment_summary.neutral + body.sentiment_summary.negative, 100);
  assert.ok(res.headers.get("x-receipt-id"), "a receipt id header must be present");

  const item = body.complaints[0];
  assert.deepEqual(Object.keys(item).sort(), ["author", "date", "engagement", "sentiment", "source", "text", "url"]);
});

test("every call writes a receipt", async () => {
  await get("/v1/mentions?product=receipt%20test&limit=5", { "x-api-key": "sk_test_sandbox" });
  const res = await get("/v1/receipts?limit=5", { "x-api-key": "sk_test_sandbox" });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(body.count >= 1);
  const receipt = body.receipts[0];
  assert.ok(receipt.receipt_id.startsWith("rcpt_"));
  assert.ok(receipt.timestamp && receipt.product && receipt.result_summary);
  assert.equal(receipt.product, "receipt test");
});

test("usage reports spend, cap and reset", async () => {
  const res = await get("/v1/usage", { "x-api-key": "sk_test_sandbox" });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(body.requests_today >= 1);
  assert.equal(body.sandbox, true);
  assert.ok(body.resets_at.endsWith("Z"));
});

test("daily cap produces a clear 429 before any scraping", async () => {
  const headers = { "x-api-key": "sk_test_live_capped" };
  const first = await get("/v1/mentions?product=protein%20powder&limit=5", headers);
  assert.equal(first.status, 429);
  const body = await first.json();
  assert.equal(body.error.code, "daily_cap_exceeded");
  assert.ok(body.error.details.daily_cap_usd > 0);
  assert.ok(body.error.details.resets_at);
});

test("admin can create, list, patch and revoke keys", async () => {
  const adminHeaders = { "x-admin-token": "test-admin-token", "content-type": "application/json" };

  const created = await fetch(`${base}/admin/keys`, {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ name: "acme", daily_cap_usd: 2.5, rate_limit_per_minute: 10 }),
  });
  assert.equal(created.status, 201);
  const key = await created.json();
  assert.ok(key.api_key.startsWith("pmk_live_"));
  assert.equal(key.daily_cap_usd, 2.5);

  const list = await (await fetch(`${base}/admin/keys`, { headers: adminHeaders })).json();
  assert.ok(list.keys.some((k) => k.id === key.key_id));
  assert.ok(!("hash" in list.keys[0]), "hashes must never be exposed");

  const patched = await fetch(`${base}/admin/keys/${key.key_id}`, {
    method: "PATCH",
    headers: adminHeaders,
    body: JSON.stringify({ daily_cap_usd: 9 }),
  });
  assert.equal(patched.status, 200);
  assert.equal((await patched.json()).dailyCapUsd, 9);

  const revoked = await fetch(`${base}/admin/keys/${key.key_id}`, { method: "DELETE", headers: adminHeaders });
  assert.equal(revoked.status, 200);

  const afterRevoke = await get("/v1/mentions?product=anything", { "x-api-key": key.api_key });
  assert.equal(afterRevoke.status, 401);
});

test("admin endpoints reject a bad token", async () => {
  const res = await fetch(`${base}/admin/keys`, { headers: { "x-admin-token": "wrong" } });
  assert.equal(res.status, 401);
  assert.equal((await res.json()).error.code, "unauthorized_admin");
});

test("unknown routes return a structured 404", async () => {
  const res = await get("/v1/nope");
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error.code, "not_found");
});

test("openapi and skill documents are served", async () => {
  const spec = await get("/v1/openapi.json");
  assert.equal(spec.status, 200);
  const doc = await spec.json();
  assert.equal(doc.openapi, "3.1.0");
  assert.ok(doc.paths["/v1/mentions"]);

  const skill = await get("/v1/skill.md");
  assert.equal(skill.status, 200);
  const text = await skill.text();
  assert.ok(text.includes("Use this tool when you need real recent online opinions"));
});
