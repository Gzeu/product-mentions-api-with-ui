import { newId } from "../config.js";

/**
 * Request ID Middleware
 * Ensures every request has a deterministic, validated ID for tracing.
 * Constraints: No external dependencies, strict regex validation.
 */
export function requestId(req, res, next) {
  const incoming = req.get("x-request-id");
  
  // Validation: must be string, alphanumeric/dash, length 6-64
  const isValid = (val) => typeof val === "string" && /^[\w-]{6,64}$/.test(val);
  
  const id = isValid(incoming) ? incoming : newId("req");
  
  req.requestId = id;
  res.set("X-Request-Id", id);
  
  next();
}
