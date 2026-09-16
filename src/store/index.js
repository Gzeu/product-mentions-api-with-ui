import { config } from "../config.js";
import { FileStore } from "./file.js";
import { MemoryStore } from "./memory.js";
import { RedisStore } from "./redis.js";

let store = null;

export function getStore() {
  if (!store) throw new Error("Store not initialised — call initStore() first");
  return store;
}

export async function initStore() {
  if (store) return store;

  const requested = config.storeDriver;
  const hasRedis = Boolean(config.upstashUrl || config.redisUrl);

  const useRedis = requested === "redis" || (requested === "auto" && hasRedis);
  const useFile =
    requested === "file" ||
    (requested === "auto" && !hasRedis && !config.isServerless);

  if (useRedis) {
    try {
      const redis = await RedisStore.create();
      if (redis) {
        await redis.init();
        store = redis;
        return store;
      }
      console.warn("[store] REDIS requested but no Redis configuration found — falling back");
    } catch (err) {
      console.warn(`[store] Redis unavailable (${err.message}) — falling back`);
    }
  }

  if (useFile) {
    store = new FileStore(config.dataFile);
    await store.init();
    if (config.env === "production") {
      console.warn(
        `[store] Using the file store (${config.dataFile}) in production. Keys, receipts and spend counters live on local disk — set REDIS_URL (or UPSTASH_*) and STORE_DRIVER=redis for anything multi-instance or redeployable.`,
      );
    }
    return store;
  }

  store = new MemoryStore();
  await store.init();
  if (config.isServerless && !hasRedis) {
    console.warn(
      "[store] Running on a serverless platform without Redis: keys, receipts and spend counters are per-instance and will not persist. Set UPSTASH_REDIS_REST_URL/TOKEN (or REDIS_URL) for production.",
    );
  }
  return store;
}

export async function closeStore() {
  if (store) {
    await store.close();
    store = null;
  }
}

export { MemoryStore, FileStore, RedisStore };
