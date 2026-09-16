import "dotenv/config";
import { createApp } from "./app.js";
import { config } from "./config.js";
import { closeStore } from "./store/index.js";
import { log } from "./logger.js";

const app = await createApp();

const server = app.listen(config.port, () => {
  log.info("server.listening", {
    port: config.port,
    env: config.env,
    store: config.storeDriver,
    docs: `${config.publicBaseUrl || `http://localhost:${config.port}`}/v1/skill.md`,
  });
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  log.info("server.shutdown", { signal });
  server.close(async () => {
    await closeStore();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 8000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (err) => log.error("unhandledRejection", { error: String(err?.stack || err) }));
process.on("uncaughtException", (err) => log.error("uncaughtException", { error: String(err?.stack || err) }));
