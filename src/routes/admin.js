import { timingSafeEqual } from "node:crypto";
import express from "express";
import { config } from "../config.js";
import { ApiError, ERROR_CODES } from "../lib/errors.js";
import { asyncHandler } from "../lib/async.js";
import { createKey, getKeyById, listKeys, mask, revokeKey, updateKey } from "../services/keys.js";
import { listAllReceipts } from "../services/receipts.js";
import { usageSummary } from "../services/usage.js";
import { log } from "../logger.js";

export const adminRouter = express.Router();

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function requireAdmin(req, res, next) {
  if (!config.adminToken) {
    return next(
      new ApiError(
        503,
        ERROR_CODES.ADMIN_DISABLED,
        "Admin API is disabled because ADMIN_TOKEN is not set on this deployment.",
      ),
    );
  }
  const token = req.get("x-admin-token") || "";
  if (!safeEqual(token, config.adminToken)) {
    log.warn("admin.unauthorized", { requestId: req.requestId, ip: req.ip });
    return next(
      new ApiError(401, ERROR_CODES.UNAUTHORIZED_ADMIN, "Invalid admin token.", {
        header: "x-admin-token",
      }),
    );
  }
  next();
}

adminRouter.use("/admin", requireAdmin);

adminRouter.post(
  "/admin/keys",
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : "unnamed";
    const sandbox = Boolean(body.sandbox);

    const dailyCapUsd =
      body.daily_cap_usd === null
        ? null
        : body.daily_cap_usd === undefined
          ? config.defaultDailyCapUsd
          : Number(body.daily_cap_usd);

    if (dailyCapUsd !== null && (!Number.isFinite(dailyCapUsd) || dailyCapUsd < 0)) {
      throw new ApiError(400, ERROR_CODES.INVALID_PARAM, "daily_cap_usd must be a non-negative number or null.", {
        parameter: "daily_cap_usd",
      });
    }

    const rateLimitPerMinute =
      body.rate_limit_per_minute === undefined
        ? config.defaultRateLimitPerMinute
        : Number(body.rate_limit_per_minute);

    if (!Number.isFinite(rateLimitPerMinute) || rateLimitPerMinute < 1) {
      throw new ApiError(400, ERROR_CODES.INVALID_PARAM, "rate_limit_per_minute must be a positive integer.", {
        parameter: "rate_limit_per_minute",
      });
    }

    const { record, apiKey } = await createKey({ name, dailyCapUsd, rateLimitPerMinute, sandbox });
    log.info("admin.key_created", { keyId: record.id, name, sandbox, dailyCapUsd });

    res.status(201).json({
      key_id: record.id,
      api_key: apiKey,
      name: record.name,
      sandbox: record.sandbox,
      daily_cap_usd: record.dailyCapUsd,
      rate_limit_per_minute: record.rateLimitPerMinute,
      created_at: record.createdAt,
      warning: "Store this key now — it is not retrievable again (only its hash is kept).",
      example: `curl -s "${config.publicBaseUrl || "http://localhost:8080"}/v1/mentions?product=standing+desk" -H "x-api-key: ${apiKey}"`,
    });
  }),
);

adminRouter.get(
  "/admin/keys",
  asyncHandler(async (req, res) => {
    const keys = await listKeys();
    res.json({ count: keys.length, keys });
  }),
);

adminRouter.get(
  "/admin/keys/:id",
  asyncHandler(async (req, res) => {
    const record = await getKeyById(req.params.id);
    if (!record) throw new ApiError(404, ERROR_CODES.NOT_FOUND, "No key with that id.", { key_id: req.params.id });
    const usage = await usageSummary(record);
    res.json({ ...mask(record), usage });
  }),
);

adminRouter.patch(
  "/admin/keys/:id",
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const patch = {};
    if (body.name !== undefined) patch.name = body.name;
    if (body.daily_cap_usd !== undefined) {
      patch.dailyCapUsd = body.daily_cap_usd === null ? null : Number(body.daily_cap_usd);
      if (patch.dailyCapUsd !== null && (!Number.isFinite(patch.dailyCapUsd) || patch.dailyCapUsd < 0)) {
        throw new ApiError(400, ERROR_CODES.INVALID_PARAM, "daily_cap_usd must be a non-negative number or null.");
      }
    }
    if (body.rate_limit_per_minute !== undefined) patch.rateLimitPerMinute = Number(body.rate_limit_per_minute);
    if (body.enabled !== undefined) patch.enabled = Boolean(body.enabled);

    const updated = await updateKey(req.params.id, patch);
    if (!updated) throw new ApiError(404, ERROR_CODES.NOT_FOUND, "No key with that id.", { key_id: req.params.id });
    log.info("admin.key_updated", { keyId: req.params.id, patch });
    res.json(updated);
  }),
);

adminRouter.delete(
  "/admin/keys/:id",
  asyncHandler(async (req, res) => {
    const revoked = await revokeKey(req.params.id);
    if (!revoked) throw new ApiError(404, ERROR_CODES.NOT_FOUND, "No key with that id.", { key_id: req.params.id });
    log.info("admin.key_revoked", { keyId: req.params.id });
    res.json({ revoked: true, key: revoked });
  }),
);

adminRouter.get(
  "/admin/receipts",
  asyncHandler(async (req, res) => {
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 50));
    res.json({ count: limit, receipts: await listAllReceipts({ limit }) });
  }),
);

adminRouter.get(
  "/admin/usage",
  asyncHandler(async (req, res) => {
    const keyId = req.query.key_id;
    if (!keyId) throw new ApiError(400, ERROR_CODES.MISSING_PARAM, "Pass ?key_id=<id>.", { parameter: "key_id" });
    const record = await getKeyById(String(keyId));
    if (!record) throw new ApiError(404, ERROR_CODES.NOT_FOUND, "No key with that id.", { key_id: keyId });
    res.json(await usageSummary(record));
  }),
);
