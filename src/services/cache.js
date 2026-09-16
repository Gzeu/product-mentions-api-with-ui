import { createHash } from "node:crypto";
import { config } from "../config.js";
import { getStore } from "../store/index.js";

function cacheKey({ product, days, limit, sources }) {
  const raw = [product.toLowerCase(), days, limit, [...sources].sort().join("+")].join("|");
  return `cache:${createHash("sha1").update(raw).digest("hex")}`;
}

export async function cacheGet(params) {
  const store = getStore();
  const hit = await store.get(cacheKey(params));
  return hit || null;
}

export async function cacheSet(params, response) {
  const store = getStore();
  const ttl = config.cacheTtlSeconds;
  if (!ttl || ttl <= 0) return;
  await store.set(cacheKey(params), response, { ttl });
}
