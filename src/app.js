import cors from "cors";
import express from "express";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { adminRouter } from "./routes/admin.js";
import { mentionsRouter } from "./routes/mentions.js";
import { metaRouter, rootHandler } from "./routes/meta.js";
import { usageRouter } from "./routes/usage.js";
import { requestId } from "./middleware/requestId.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { bootstrapKeys } from "./services/keys.js";
import { initStore } from "./store/index.js";
import { log } from "./logger.js";

let cached = null;

/** The bundled web UI lives in `public/` next to the project root. */
const publicDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

/** Builds (once) and returns the Express app. */
export async function createApp() {
  if (cached) return cached;

  const store = await initStore();
  const bootstrapped = await bootstrapKeys();
  if (bootstrapped) log.info("keys.bootstrap", { created: bootstrapped, driver: store.driver });

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", true);

  app.use(
    cors({
      origin: "*",
      methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "x-api-key", "x-admin-token", "x-request-id", "authorization"],
      exposedHeaders: [
        "X-Request-Id",
        "X-Receipt-Id",
        "X-Cost-USD",
        "X-Cached",
        "X-Sandbox",
        "X-RateLimit-Limit",
        "X-RateLimit-Remaining",
        "X-RateLimit-Reset",
        "X-Daily-Spend-USD",
        "X-Daily-Cap-USD",
        "X-Daily-Remaining-USD",
        "Retry-After",
      ],
    }),
  );

  app.use(express.json({ limit: "64kb" }));
  app.use(requestId);

  // Bundled web UI at `/`. Falls back to the JSON route map when `public/`
  // isn't present in the deployment bundle (e.g. a stripped serverless build).
  if (existsSync(publicDir)) {
    app.use(
      express.static(publicDir, {
        index: "index.html",
        etag: true,
        lastModified: true,
        maxAge: "1h",
        setHeaders(res, filePath) {
          if (filePath.endsWith("index.html")) res.setHeader("Cache-Control", "no-cache");
        },
      }),
    );
  } else {
    app.get("/", rootHandler);
  }

  app.use("/v1", metaRouter);
  app.use("/v1", mentionsRouter);
  app.use("/v1", usageRouter);
  app.use(adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  cached = app;
  return app;
}

export function resetAppForTests() {
  cached = null;
}
