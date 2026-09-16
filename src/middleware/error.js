import { ApiError, ERROR_CODES, notFound } from "../lib/errors.js";
import { log } from "../logger.js";

export function notFoundHandler(req, res, next) {
  next(notFound(req.path));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const requestId = req.requestId;

  if (err instanceof ApiError) {
    for (const [k, v] of Object.entries(err.headers || {})) res.set(k, v);
    if (err.status >= 500) log.error(err.message, { requestId, code: err.code });
    else log.warn(err.message, { requestId, code: err.code, path: req.path });
    const body = err.toJSON();
    body.error.request_id = requestId;
    return res.status(err.status).json(body);
  }

  if (err?.type === "entity.too.large") {
    return res.status(413).json({
      error: {
        code: ERROR_CODES.PAYLOAD_TOO_LARGE,
        message: "Request body too large.",
        request_id: requestId,
      },
    });
  }

  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({
      error: { code: ERROR_CODES.INVALID_PARAM, message: "Malformed JSON body.", request_id: requestId },
    });
  }

  log.error(err?.stack || String(err), { requestId });
  return res.status(500).json({
    error: {
      code: ERROR_CODES.INTERNAL_ERROR,
      message: "Unexpected server error. Quote the request_id when reporting this.",
      request_id: requestId,
    },
  });
}

export function methodNotAllowed(allowed) {
  return (req, res) =>
    res.status(405).json({
      error: {
        code: ERROR_CODES.METHOD_NOT_ALLOWED,
        message: `${req.method} is not supported here. Allowed: ${allowed.join(", ")}.`,
        details: { allowed },
        request_id: req.requestId,
      },
    });
}
