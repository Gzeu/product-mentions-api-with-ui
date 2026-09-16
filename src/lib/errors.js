/**
 * Every error the API returns has the same shape so agents never need to
 * guess:
 *
 *   { "error": { "code": "...", "message": "...", "details": {...} } }
 *
 * `code` is a stable machine-readable string. `message` is human-readable and
 * safe to surface. `details` carries structured extras (e.g. the offending
 * parameter, or the daily cap numbers).
 */

export const ERROR_CODES = {
  MISSING_API_KEY: "missing_api_key",
  INVALID_API_KEY: "invalid_api_key",
  INVALID_PARAM: "invalid_param",
  MISSING_PARAM: "missing_param",
  RATE_LIMITED: "rate_limited",
  DAILY_CAP_EXCEEDED: "daily_cap_exceeded",
  UPSTREAM_ERROR: "upstream_error",
  NO_SOURCES_AVAILABLE: "no_sources_available",
  NOT_FOUND: "not_found",
  METHOD_NOT_ALLOWED: "method_not_allowed",
  ADMIN_DISABLED: "admin_disabled",
  UNAUTHORIZED_ADMIN: "unauthorized_admin",
  PAYLOAD_TOO_LARGE: "payload_too_large",
  INTERNAL_ERROR: "internal_error",
};

export class ApiError extends Error {
  constructor(status, code, message, details = undefined, headers = undefined) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.headers = headers;
  }

  toJSON() {
    const error = { code: this.code, message: this.message };
    if (this.details !== undefined) error.details = this.details;
    return { error };
  }
}

export const badRequest = (message, details) =>
  new ApiError(400, ERROR_CODES.INVALID_PARAM, message, details);

export const missingParam = (name) =>
  new ApiError(400, ERROR_CODES.MISSING_PARAM, `Missing required query parameter "${name}".`, {
    parameter: name,
    example: `/v1/mentions?product=standing%20desk`,
  });

export const unauthorized = (message, details) =>
  new ApiError(401, ERROR_CODES.INVALID_API_KEY, message, details);

export const notFound = (path) =>
  new ApiError(404, ERROR_CODES.NOT_FOUND, `No route matches ${path}.`, {
    hint: "See GET /v1 or GET /v1/openapi.json for the full route list.",
  });
