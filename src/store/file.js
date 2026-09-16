import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

/**
 * Single-file JSON store for local dev and single-box deploys.
 * Keeps everything in memory and persists with a debounced atomic write so a
 * burst of requests never hammers the disk.
 */
export class FileStore {
  constructor(path) {
    this.driver = "file";
    this.path = path;
    this.values = new Map();
    this.lists = new Map();
    this.writeTimer = null;
    this.dirty = false;
    this.closed = false;
  }

  async init() {
    try {
      const raw = await readFile(this.path, "utf8");
      const parsed = JSON.parse(raw);
      const now = Date.now();
      for (const [key, entry] of Object.entries(parsed.values || {})) {
        if (entry.expiresAt && entry.expiresAt <= now) continue;
        this.values.set(key, entry);
      }
      for (const [key, list] of Object.entries(parsed.lists || {})) {
        this.lists.set(key, Array.isArray(list) ? list : []);
      }
    } catch (err) {
      if (err.code !== "ENOENT") {
        console.warn(`[store:file] could not read ${this.path}: ${err.message}`);
      }
    }
  }

  scheduleSave() {
    this.dirty = true;
    if (this.writeTimer || this.closed) return;
    this.writeTimer = setTimeout(() => {
      this.writeTimer = null;
      this.flush().catch((err) => console.warn(`[store:file] write failed: ${err.message}`));
    }, 200);
    if (typeof this.writeTimer.unref === "function") this.writeTimer.unref();
  }

  async flush() {
    if (!this.dirty || this.closed) return;
    this.dirty = false;
    const payload = JSON.stringify({
      version: 1,
      savedAt: new Date().toISOString(),
      values: Object.fromEntries(this.values),
      lists: Object.fromEntries(this.lists),
    });
    const tmp = `${this.path}.tmp-${process.pid}`;
    await mkdir(dirname(this.path), { recursive: true });
    await writeFile(tmp, payload, "utf8");
    await rename(tmp, this.path);
  }

  async get(key) {
    const entry = this.values.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt <= Date.now()) {
      this.values.delete(key);
      this.scheduleSave();
      return null;
    }
    return entry.value;
  }

  async set(key, value, { ttl } = {}) {
    this.values.set(key, { value, expiresAt: ttl ? Date.now() + ttl * 1000 : 0 });
    this.scheduleSave();
    return true;
  }

  async del(key) {
    this.values.delete(key);
    this.lists.delete(key);
    this.scheduleSave();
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
    this.scheduleSave();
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
    this.scheduleSave();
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
    return { ok: true, driver: "file", path: this.path };
  }

  async close() {
    this.closed = true;
    if (this.writeTimer) clearTimeout(this.writeTimer);
    this.writeTimer = null;
    await this.flush();
  }
}
