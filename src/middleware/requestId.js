import { newId } from "../config.js";

export function requestId(req, res, next) {
  const incoming = req.get("x-request-id");
  const id = (incoming && typeof incoming === "string" && /^[\w-]{6,64}$/.test(incoming)) ? incoming : newId("req");
  req.requestId = id;
  res.set("X-Request-Id", id);
  next();
}
