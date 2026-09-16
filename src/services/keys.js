import { config, newApiKey, newId, sha256 } from "../config.js";
import { ApiError, ERROR_CODES } from "../lib/errors.js";
import { getStore } from "../store/index.js";

const KEY_PREFIX = "key:";

function recordKey(hash) {
  return `${KEY_PREFIX}${hash}`;
}

/** Parses `key:name:dailyCapUsd:rpm` entries from the API_KEYS env var. */
export function parseEnvKeys(raw = config.apiKeys) {
  const out = [];
  for (const entry of raw) {
    const parts = entry.split(":");
    const key = (parts[0] || "").trim();
    if (!key) continue;
    out.push({
      apiKey: key,
      name: (parts[1] || "env-key").trim(),
      dailyCapUsd: parts[2] !== undefined && parts[2] !== "" ? Number(parts[2]) : config.defaultDailyCapUsd,
      rateLimitPerMinute:
        parts[3] !== undefined && parts[3] !== "" ? Number(parts[3]) : config.defaultRateLimitPerMinute,
    });
  }
  return out;
}

function makeRecord({ name, dailyCapUsd, rateLimitPerMinute, sandbox = false, apiKey }) {
  const now = new Date().toISOString();
  const hash = sha256(apiKey);
  return {
    id: newId(sandbox ? "key_test" : "key"),
    name,
    hash,
    prefix: apiKey.slice(0, 12),
    sandbox,
    dailyCapUsd: dailyCapUsd === null || dailyCapUsd === undefined ? null : Number(dailyCapUsd),
    rateLimitPerMinute: Number(rateLimitPerMinute) || config.defaultRateLimitPerMinute,
    createdAt: now,
    enabled: true,
    source: "api",
    lastUsedAt: null,
    totalRequests: 0,
    totalCostUsd: 0,
  };
}

/** Creates bootstrap records for keys defined in the environment. */
export async function bootstrapKeys() {
  const store = getStore();
  let created = 0;

  for (const entry of parseEnvKeys()) {
    const hash = sha256(entry.apiKey);
    const existing = await store.get(recordKey(hash));
    const record = existing
      ? { ...existing, name: entry.name, dailyCapUsd: entry.dailyCapUsd, rateLimitPerMinute: entry.rateLimitPerMinute, enabled: true, source: "env" }
      : { ...makeRecord({ ...entry, sandbox: false }), source: "env" };
    await store.set(recordKey(hash), record);
    if (!existing) created++;
  }

  for (const apiKey of config.sandboxKeys) {
    const hash = sha256(apiKey);
    const existing = await store.get(recordKey(hash));
    if (!existing) {
      await store.set(
        recordKey(hash),
        makeRecord({
          apiKey,
          name: "sandbox",
          dailyCapUsd: null,
          rateLimitPerMinute: config.defaultRateLimitPerMinute,
          sandbox: true,
        }),
      );
      created++;
    }
  }

  return created;
}

/** Looks up a plaintext key. Returns the record or null. */
export async function findKey(apiKey) {
  if (!apiKey) return null;
  const store = getStore();
  const hash = sha256(apiKey);
  const record = await store.get(recordKey(hash));
  if (record) return record;
  if (config.sandboxKeys.includes(apiKey)) {
    const sandbox = makeRecord({
      apiKey,
      name: "sandbox",
      dailyCapUsd: null,
      rateLimitPerMinute: config.defaultRateLimitPerMinute,
      sandbox: true,
    });
    await store.set(recordKey(hash), sandbox);
    return sandbox;
  }
  return null;
}

export async function createKey({
  name = "unnamed",
  dailyCapUsd = config.defaultDailyCapUsd,
  rateLimitPerMinute = config.defaultRateLimitPerMinute,
  sandbox = false,
} = {}) {
  const store = getStore();
  const apiKey = newApiKey(sandbox);
  const record = makeRecord({ name, dailyCapUsd, rateLimitPerMinute, sandbox, apiKey });
  await store.set(recordKey(record.hash), record);
  return { record, apiKey };
}

export async function listKeys() {
  const store = getStore();
  const keys = await store.keys(KEY_PREFIX);
  const records = [];
  for (const k of keys) {
    const rec = await store.get(k);
    if (rec) records.push(mask(rec));
  }
  records.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  return records;
}

export async function revokeKey(id) {
  const store = getStore();
  const keys = await store.keys(KEY_PREFIX);
  for (const k of keys) {
    const rec = await store.get(k);
    if (rec && rec.id === id) {
      await store.set(k, { ...rec, enabled: false, revokedAt: new Date().toISOString() });
      return mask({ ...rec, enabled: false });
    }
  }
  return null;
}

export async function getKeyById(id) {
  const store = getStore();
  const keys = await store.keys(KEY_PREFIX);
  for (const k of keys) {
    const rec = await store.get(k);
    if (rec && rec.id === id) return rec;
  }
  return null;
}

/** Applies a partial update to a key record. Returns the masked record or null. */
export async function updateKey(id, patch = {}) {
  const store = getStore();
  const keys = await store.keys(KEY_PREFIX);
  for (const k of keys) {
    const rec = await store.get(k);
    if (!rec || rec.id !== id) continue;

    const next = { ...rec };
    if (patch.name !== undefined) next.name = String(patch.name).slice(0, 80);
    if (patch.dailyCapUsd !== undefined) {
      next.dailyCapUsd = patch.dailyCapUsd === null ? null : Number(patch.dailyCapUsd);
    }
    if (patch.rateLimitPerMinute !== undefined) {
      next.rateLimitPerMinute = Number(patch.rateLimitPerMinute);
    }
    if (patch.enabled !== undefined) next.enabled = Boolean(patch.enabled);
    next.updatedAt = new Date().toISOString();

    await store.set(k, next);
    return mask(next);
  }
  return null;
}

export async function touchKey(record, { costUsd = 0 } = {}) {
  const store = getStore();
  const updated = {
    ...record,
    lastUsedAt: new Date().toISOString(),
    totalRequests: (record.totalRequests || 0) + 1,
    totalCostUsd: Number(((record.totalCostUsd || 0) + costUsd).toFixed(6)),
  };
  await store.set(recordKey(record.hash), updated);
  return updated;
}

export function mask(record) {
  const { hash, ...rest } = record;
  return { ...rest, key: `${record.prefix}…` };
}

export function requireEnabled(record) {
  if (!record.enabled) {
    throw new ApiError(401, ERROR_CODES.INVALID_API_KEY, "This API key has been revoked.", {
      key_id: record.id,
    });
  }
  return record;
}
