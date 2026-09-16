const ENTITIES = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#x27;": "'",
  "&nbsp;": " ",
  "&mdash;": "—",
  "&ndash;": "–",
  "&hellip;": "…",
  "&#x200B;": "",
};

export function unescapeHtml(str) {
  return String(str || "").replace(/&[a-z#0-9x]+;/gi, (m) => ENTITIES[m.toLowerCase()] ?? m);
}

export function stripHtml(str) {
  return unescapeHtml(
    String(str || "")
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<\/p>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  );
}

export function normalizeWhitespace(str) {
  return String(str || "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanText(str, { maxLength = 600 } = {}) {
  const cleaned = normalizeWhitespace(stripHtml(str));
  if (cleaned.length <= maxLength) return cleaned;
  const slice = cleaned.slice(0, maxLength);
  const lastStop = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));
  const cut = lastStop > maxLength * 0.6 ? slice.slice(0, lastStop + 1) : slice;
  return `${cut.trim()}…`;
}

export function toIsoDate(value) {
  if (value === undefined || value === null || value === "") return null;
  let date;
  if (typeof value === "number") {
    date = new Date(value < 1e12 ? value * 1000 : value);
  } else {
    date = new Date(value);
  }
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getUTCFullYear();
  if (year < 2000 || year > 2100) return null;
  return date.toISOString();
}

export function hostnameOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function dedupeKey(item) {
  const url = String(item.url || "")
    .split("?")[0]
    .replace(/\/+$/, "")
    .toLowerCase();
  const text = normalizeWhitespace(item.text || "")
    .toLowerCase()
    .slice(0, 140);
  return url ? `u:${url}` : `t:${text}`;
}

export function isLikelySpam(text) {
  const t = String(text || "");
  if (t.length < 12) return true;
  if (/\[removed\]|\[deleted\]/i.test(t)) return true;
  const links = (t.match(/https?:\/\//g) || []).length;
  if (links >= 4) return true;
  const caps = t.replace(/[^A-Za-z]/g, "");
  if (caps.length > 30 && caps === caps.toUpperCase()) return true;
  return false;
}
