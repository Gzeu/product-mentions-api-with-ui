import { ApiError, ERROR_CODES } from "../lib/errors.js";
import { findKey, requireEnabled } from "../services/keys.js";

/**
 * API key auth. Accepts either:
 *   x-api-key: <key>
 *   Authorization: Bearer <key>
 */
export async function authenticate(req, res, next) {
  try {
    const headerKey = req.get("x-api-key");
    const authHeader = req.get("authorization") || "";
    const bearer = /^Bearer\s+(.+)$/i.exec(authHeader)?.[1];
    const apiKey = (headerKey || bearer || "").trim();

    if (!apiKey) {
      throw new ApiError(
        401,
        ERROR_CODES.MISSING_API_KEY,
        "Missing API key. Send it in the x-api-key header.",
        {
          header: "x-api-key",
          example: "curl -H 'x-api-key: YOUR_KEY' ...",
          hint: "Use the sandbox key from your .env (default: sk_test_sandbox) to try the API without cost.",
        },
      );
    }

    const record = await findKey(apiKey);
    if (!record) {
      throw new ApiError(401, ERROR_CODES.INVALID_API_KEY, "Unknown API key.", {
        hint: "Check the key, or create a new one with POST /admin/keys.",
      });
    }

    requireEnabled(record);
    req.apiKey = record;
    next();
  } catch (err) {
    next(err);
  }
}
