import { config } from "../config.js";

export class UpstreamError extends Error {
  constructor(source, message, status = null, body = null) {
    super(message);
    this.name = "UpstreamError";
    this.source = source;
    this.status = status;
    this.body = body;
  }
}

/**
 * fetch() with a hard timeout, optional retry on transient failures, and a
 * normalized error type. Never throws anything other than UpstreamError.
 */
export async function request(url, options = {}) {
  const {
    method = "GET",
    headers = {},
    body,
    timeoutMs = config.fetchTimeoutMs,
    retries = 1,
    source = "upstream",
    retryStatuses = [429, 500, 502, 503, 504],
    signal: outerSignal,
  } = options;

  let lastError = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onAbort = () => controller.abort();
    if (outerSignal) {
      if (outerSignal.aborted) controller.abort();
      else outerSignal.addEventListener("abort", onAbort, { once: true });
    }

    try {
      const res = await fetch(url, {
        method,
        headers,
        body,
        signal: controller.signal,
        redirect: "follow",
      });

      const text = await res.text();

      if (!res.ok) {
        lastError = new UpstreamError(
          source,
          `${source} responded with HTTP ${res.status}`,
          res.status,
          text.slice(0, 500),
        );
        if (attempt < retries && retryStatuses.includes(res.status)) {
          await sleep(250 * (attempt + 1));
          continue;
        }
        throw lastError;
      }

      return { ok: true, status: res.status, text, headers: res.headers };
    } catch (err) {
      if (err instanceof UpstreamError) {
        if (attempt >= retries || !retryStatuses.includes(err.status)) throw err;
        lastError = err;
        continue;
      }
      lastError = new UpstreamError(
        source,
        err.name === "AbortError"
          ? `${source} timed out after ${timeoutMs}ms`
          : `${source} request failed: ${err.message}`,
      );
      if (attempt < retries) {
        await sleep(250 * (attempt + 1));
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
      if (outerSignal) outerSignal.removeEventListener("abort", onAbort);
    }
  }

  throw lastError || new UpstreamError(source, `${source} request failed`);
}

export async function requestJson(url, options = {}) {
  const res = await request(url, options);
  try {
    return { ok: true, data: JSON.parse(res.text), status: res.status };
  } catch {
    throw new UpstreamError(options.source || "upstream", "Response was not valid JSON", res.status);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export { sleep };
