import { config } from "../config.js";

/**
 * Redis-backed store. Works with either Upstash's REST client (ideal on
 * Vercel/edge) or a plain Redis connection via ioredis (Railway, Fly, local).
 *
 * Values are stored as JSON strings and decoded on read; that keeps behaviour
 * identical between the two clients and matches MemoryStore/FileStore.
 */
export class RedisStore {
  constructor({ client, adapter, prefix }) {
    this.driver = adapter === "upstash" ? "redis:upstash" : "redis:ioredis";
    this.client = client;
    this.adapter = adapter;
    this.prefix = prefix;
  }

  static async create() {
    if (config.upstashUrl && config.upstashToken) {
      const { Redis } = await import("@upstash/redis");
      const client = new Redis({ url: config.upstashUrl, token: config.upstashToken });
      return new RedisStore({ client, adapter: "upstash", prefix: config.redisPrefix });
    }
    if (config.redisUrl) {
      const { default: IORedis } = await import("ioredis");
      const client = new IORedis(config.redisUrl, {
        maxRetriesPerRequest: 2,
        lazyConnect: false,
        enableOfflineQueue: false,
      });
      client.on("error", (err) => console.warn(`[store:redis] ${err.message}`));
      return new RedisStore({ client, adapter: "ioredis", prefix: config.redisPrefix });
    }
    return null;
  }

  k(key) {
    return `${this.prefix}${key}`;
  }

  async init() {
    await this.client.set(this.k("__health"), "1");
  }

  async get(key) {
    const raw = await this.client.get(this.k(key));
    return decode(raw);
  }

  async set(key, value, { ttl } = {}) {
    const encoded = JSON.stringify(value);
    if (ttl) await this.client.set(this.k(key), encoded, "EX", ttl);
    else await this.client.set(this.k(key), encoded);
    return true;
  }

  async del(key) {
    await this.client.del(this.k(key));
    return true;
  }

  async incrByFloat(key, delta, { ttl } = {}) {
    const next = Number(await this.client.incrbyfloat(this.k(key), delta));
    if (ttl) await this.client.expire(this.k(key), ttl);
    return Number(next.toFixed(6));
  }

  async push(key, value, { maxLen = 1000 } = {}) {
    const full = this.k(key);
    const length = await this.client.lpush(full, JSON.stringify(value));
    if (maxLen > 0) await this.client.ltrim(full, 0, maxLen - 1);
    return Number(length);
  }

  async range(key, { start = 0, end = -1 } = {}) {
    const raw = await this.client.lrange(this.k(key), start, end);
    return (raw || []).map(decode).filter((v) => v !== null);
  }

  async keys(prefix = "") {
    const match = `${this.k(prefix)}*`;
    const out = [];
    if (this.adapter === "upstash") {
      let cursor = 0;
      do {
        const [next, batch] = await this.client.scan(cursor, { match, count: 200 });
        out.push(...(batch || []).map((k) => k.slice(this.prefix.length)));
        cursor = Number(next);
      } while (cursor !== 0);
    } else {
      let cursor = "0";
      do {
        const [next, batch] = await this.client.scan(cursor, "MATCH", match, "COUNT", 200);
        out.push(...(batch || []).map((k) => k.slice(this.prefix.length)));
        cursor = next;
      } while (cursor !== "0");
    }
    return out;
  }

  async health() {
    try {
      await this.client.get(this.k("__health"));
      return { ok: true, driver: this.driver };
    } catch (err) {
      return { ok: false, driver: this.driver, error: err.message };
    }
  }

  async close() {
    try {
      await this.client.quit?.();
    } catch {
      /* ignore */
    }
  }
}

function decode(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}
