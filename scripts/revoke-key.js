#!/usr/bin/env node
/**
 * Revoke (disable) an API key.
 *   node scripts/revoke-key.js key_abc123
 *   node scripts/revoke-key.js --prefix pmk_live_9f2c   (revokes every match)
 */
import "dotenv/config";
import { parseArgs } from "node:util";
import { closeStore, initStore } from "../src/store/index.js";
import { bootstrapKeys, listKeys, revokeKey } from "../src/services/keys.js";

const { values, positionals } = parseArgs({
  options: {
    prefix: { type: "string" },
    help: { type: "boolean", short: "h", default: false },
  },
  allowPositionals: true,
});

if (values.help || (positionals.length === 0 && !values.prefix)) {
  console.log(`Usage:
  node scripts/revoke-key.js <key_id>
  node scripts/revoke-key.js --prefix <key_prefix>
  node scripts/list-keys.js        # to find ids/prefixes`);
  process.exit(values.help ? 0 : 1);
}

await initStore();
await bootstrapKeys();

const targets = values.prefix
  ? (await listKeys()).filter((k) => k.prefix.startsWith(values.prefix)).map((k) => k.id)
  : positionals;

let revoked = 0;
for (const id of targets) {
  const result = await revokeKey(id);
  if (result) {
    revoked++;
    console.log(`Revoked ${result.id} (${result.name})`);
  } else {
    console.error(`No key with id ${id}`);
  }
}

console.log(`\n${revoked} key(s) revoked.`);
await closeStore();
