/**
 * In-memory store. All values are kept as JSON-serializable JS values.
 * Interface shared by every driver:
 *
 *   get(key) -> value|null
 *   set(key, value, {ttl}) 
 *   del(key)
 *   incrByFloat(key, delta, {ttl}) -> number
 *   push(key, value, {maxLen}) -> length      (newest first)
 *   range(key, {start, end}) -> value[]
 *   keys(prefix) -> string[]
 *   health() -> {ok, driver}
 */
export class MemoryStore {
  constructor() {
    this.driver = "memory";
    this.values = new Map();
    this.lists = new Map();
  }

  async init() {}

  async get(key) {
    const entry = this.values.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt <= Date.now()) {
      this.values.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key, value, { ttl } = {}) {
    this.values.set(key, {
      value,
      expiresAt: ttl ? Date.now() + ttl * 1000 : 0,
    });
    return true;
  }

  async del(key) {
    this.values.delete(key);
    this.lists.delete(key);
    return true;
  }

  async incrByFloat(key, delta, { ttl } = {}) {
    const current = Number(await this.get(key)) || 0;
    const next = Number((current + delta).toFixed(6));
    const existing = this.values.get(key);
    const expiresAt =
      existing && existing.expiresAt && existing.expiresAt > Date.now()
        ? existing.expiresAt
        : ttl
          ? Date.now() + ttl * 1000
          : 0;
    this.values.set(key, { value: next, expiresAt });
    return next;
  }

  async push(key, value, { maxLen = 1000 } = {}) {
    let list = this.lists.get(key);
    if (!list) {
      list = [];
      this.lists.set(key, list);
    }
    list.unshift(value);
    if (list.length > maxLen) list.length = maxLen;
    return list.length;
  }

  async range(key, { start = 0, end = -1 } = {}) {
    const list = this.lists.get(key) || [];
    const stop = end < 0 ? list.length + end : end;
    return list.slice(start, stop + 1);
  }

  async keys(prefix = "") {
    const out = new Set();
    for (const key of this.values.keys()) if (key.startsWith(prefix)) out.add(key);
    for (const key of this.lists.keys()) if (key.startsWith(prefix)) out.add(key);
    return [...out];
  }

  async health() {
    return { ok: true, driver: "memory" };
  }

  async close() {}
}
