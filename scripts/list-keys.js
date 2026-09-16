#!/usr/bin/env node
/** List every configured API key (masked) with today's usage. */
import "dotenv/config";
import { closeStore, getStore, initStore } from "../src/store/index.js";
import { bootstrapKeys, listKeys, getKeyById } from "../src/services/keys.js";
import { usageSummary } from "../src/services/usage.js";

await initStore();
await bootstrapKeys();

const store = getStore();
const keys = await listKeys();

if (keys.length === 0) {
  console.log("No API keys configured. Create one with: node scripts/create-key.js --name my-app");
} else {
  console.log(`Store: ${store.driver} — ${keys.length} key(s)\n`);
  for (const key of keys) {
    const record = await getKeyById(key.id);
    const usage = await usageSummary(record);
    console.log(
      [
        `  ${key.id}  ${key.prefix}…`,
        `    name            ${key.name}`,
        `    sandbox         ${key.sandbox}`,
        `    enabled         ${key.enabled}`,
        `    daily_cap_usd   ${key.dailyCapUsd === null ? "unlimited" : key.dailyCapUsd}`,
        `    rpm             ${key.rateLimitPerMinute}`,
        `    requests_today  ${usage.requests_today}`,
        `    spend_today     $${usage.spend_today_usd}  (remaining ${usage.remaining_usd === null ? "n/a" : "$" + usage.remaining_usd})`,
        `    spend_total     $${usage.spend_total_usd}`,
        `    last_used_at    ${key.lastUsedAt || "never"}`,
      ].join("\n"),
    );
  }
}

await closeStore();
