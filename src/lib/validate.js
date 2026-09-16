import { badRequest, missingParam } from "./errors.js";
import { normalizeWhitespace } from "./text.js";

export const VALID_SOURCES = ["reddit", "web", "x"];

function clampInt(raw, name, { min, max, fallback }) {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || Math.floor(n) !== n) {
    throw badRequest(`"${name}" must be an integer.`, { parameter: name, received: String(raw) });
  }
  if (n < min || n > max) {
    throw badRequest(`"${name}" must be between ${min} and ${max}.`, {
      parameter: name,
      received: n,
      min,
      max,
    });
  }
  return n;
}

/**
 * Validates and normalizes GET /v1/mentions query params.
 * Returns { product, days, limit, sources, sourceParam }.
 */
export function validateMentionsQuery(query = {}) {
  const rawProduct = query.product ?? query.q ?? query.brand;
  if (rawProduct === undefined || rawProduct === null || String(rawProduct).trim() === "") {
    throw missingParam("product");
  }

  const product = normalizeWhitespace(rawProduct);
  if (product.length < 2) {
    throw badRequest('"product" must be at least 2 characters long.', { parameter: "product" });
  }
  if (product.length > 140) {
    throw badRequest('"product" must be 140 characters or fewer.', {
      parameter: "product",
      received_length: product.length,
    });
  }

  const days = clampInt(query.days, "days", { min: 1, max: 365, fallback: 90 });
  const limit = clampInt(query.limit, "limit", { min: 1, max: 200, fallback: 50 });

  const sourceParam = String(query.source ?? "all").trim().toLowerCase();
  const requested = sourceParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  for (const s of requested) {
    if (s !== "all" && !VALID_SOURCES.includes(s)) {
      throw badRequest(`"source" must be one of: all, ${VALID_SOURCES.join(", ")}.`, {
        parameter: "source",
        received: s,
        allowed: ["all", ...VALID_SOURCES],
      });
    }
  }

  const sources =
    requested.length === 0 || requested.includes("all")
      ? [...VALID_SOURCES]
      : [...new Set(requested)].filter((s) => s !== "all");

  return { product, days, limit, sources, sourceParam: sourceParam || "all" };
}

export function periodLabel(days) {
  if (days === 1) return "last 24 hours";
  if (days === 7) return "last 7 days";
  if (days === 30) return "last 30 days";
  if (days === 90) return "last 90 days";
  if (days === 365) return "last 365 days";
  return `last ${days} days`;
}
