#!/usr/bin/env node
/**
 * Create (or update) an API key.
 *
 *   node scripts/create-key.js --name acme --daily-cap 5 --rpm 30
 *   node scripts/create-key.js --name ci-tests --sandbox
 *   node scripts/create-key.js --update key_abc123 --daily-cap 25
 *
 * Works against whatever store the deployment uses (Redis, file, memory), so
 * run it with the same .env as the server. Prints the plaintext key exactly
 * once — only its SHA-256 hash is persisted.
 */
import "dotenv/config";
import { parseArgs } from "node:util";
import { config } from "../src/config.js";
import { closeStore, getStore, initStore } from "../src/store/index.js";
import { bootstrapKeys, createKey, getKeyById, updateKey, mask } from "../src/services/keys.js";

const { values } = parseArgs({
  options: {
    name: { type: "string", short: "n" },
    "daily-cap": { type: "string", short: "c" },
    rpm: { type: "string", short: "r" },
    sandbox: { type: "boolean", default: false },
    update: { type: "string" },
    help: { type: "boolean", short: "h", default: false },
  },
  allowPositionals: false,
});

if (values.help) {
  console.log(`Usage:
  node scripts/create-key.js [options]

Options:
  -n, --name <name>         Label for the key (default: unnamed)
  -c, --daily-cap <usd>     Daily spend cap in USD (default: ${config.defaultDailyCapUsd}); use "none" for unlimited
  -r, --rpm <n>             Requests per minute (default: ${config.defaultRateLimitPerMinute})
      --sandbox             Sandbox key (sample data, $0, no scraping)
      --update <key_id>     Update an existing key instead of creating one
  -h, --help                Show this help
`);
  process.exit(0);
}

function parseCap(raw) {
  if (raw === undefined) return config.defaultDailyCapUsd;
  if (/^(none|null|unlimited|-1)$/i.test(String(raw))) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) {
    console.error(`Invalid --daily-cap: ${raw}`);
    process.exit(1);
  }
  return n;
}

await initStore();
await bootstrapKeys();

const store = getStore();

if (values.update) {
  const existing = await getKeyById(values.update);
  if (!existing) {
    console.error(`No key with id ${values.update}`);
    await closeStore();
    process.exit(1);
  }
  const updated = await updateKey(values.update, {
    name: values.name,
    dailyCapUsd: values["daily-cap"] !== undefined ? parseCap(values["daily-cap"]) : undefined,
    rateLimitPerMinute: values.rpm ? Number(values.rpm) : undefined,
  });
  console.log("Key updated:", JSON.stringify(updated, null, 2));
  await closeStore();
  process.exit(0);
}

const { record, apiKey } = await createKey({
  name: values.name || "unnamed",
  dailyCapUsd: parseCap(values["daily-cap"]),
  rateLimitPerMinute: values.rpm ? Number(values.rpm) : config.defaultRateLimitPerMinute,
  sandbox: values.sandbox,
});

const base = config.publicBaseUrl || `http://localhost:${config.port}`;

console.log(`
┌──────────────────────────────────────────────────────────────────────┐
│  New API key created — copy it now, it will not be shown again.      │
└──────────────────────────────────────────────────────────────────────┘

  api_key           ${apiKey}
  key_id            ${record.id}
  name              ${record.name}
  sandbox           ${record.sandbox}
  daily_cap_usd     ${record.dailyCapUsd === null ? "unlimited" : record.dailyCapUsd}
  rate_limit/min    ${record.rateLimitPerMinute}
  store             ${store.driver}

Try it:

  curl -s "${base}/v1/mentions?product=standing%20desk&limit=10" \\
    -H "x-api-key: ${apiKey}"

Keep it across restarts by adding this line to .env:

  API_KEYS=${apiKey}:${record.name}:${record.dailyCapUsd === null ? "" : record.dailyCapUsd}:${record.rateLimitPerMinute}
`);

if (store.driver === "memory") {
  console.log(
    "⚠  The memory store is not persistent: the key disappears when this process exits.\n" +
      "   For local persistence set STORE_DRIVER=file (default outside serverless), or add the\n" +
      "   API_KEYS line above to .env, which is re-bootstrapped on every start.\n",
  );
}

console.log(`Stored key record: ${JSON.stringify(mask(record))}`);

await closeStore();
