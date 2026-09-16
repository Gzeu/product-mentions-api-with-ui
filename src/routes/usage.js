import express from "express";
import { asyncHandler } from "../lib/async.js";
import { authenticate } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { listReceipts } from "../services/receipts.js";
import { usageSummary } from "../services/usage.js";

export const usageRouter = express.Router();

usageRouter.get(
  "/usage",
  authenticate,
  rateLimit,
  asyncHandler(async (req, res) => {
    res.json(await usageSummary(req.apiKey));
  }),
);

usageRouter.get(
  "/receipts",
  authenticate,
  rateLimit,
  asyncHandler(async (req, res) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 20));
    const receipts = await listReceipts(req.apiKey.id, { limit });
    res.json({
      key_id: req.apiKey.id,
      count: receipts.length,
      receipts,
    });
  }),
);
