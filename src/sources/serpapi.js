import { config } from "../config.js";
import { requestJson } from "../lib/http.js";
import { cleanText, hostnameOf, toIsoDate } from "../lib/text.js";

const ENDPOINT = "https://serpapi.com/search.json";

export const serpapiSource = {
  name: "web",
  provider: "serpapi",
  costKey: "web",

  isConfigured() {
    return Boolean(config.serpapiApiKey);
  },

  async search({ query, days, maxResults = 8, tag = "web" }) {
    const params = new URLSearchParams({
      engine: "google",
      q: query,
      num: String(Math.min(20, Math.max(3, maxResults))),
      api_key: config.serpapiApiKey,
      tbs: serpTimeRange(days),
      hl: "en",
    });

    const { data } = await requestJson(`${ENDPOINT}?${params}`, {
      source: "serpapi",
      retries: 1,
    });

    const results = Array.isArray(data?.organic_results) ? data.organic_results : [];
    return results.map((r) => ({
      id: `web:${hostnameOf(r.link) || "web"}:${hashish(r.link)}`,
      text: cleanText(r.snippet || r.title || ""),
      source: tag,
      date: toIsoDate(r.date) || extractDateFromSnippet(r.snippet),
      url: r.link || null,
      author: hostnameOf(r.link),
      engagement: 0,
      provider: "serpapi",
      _title: cleanText(r.title || "", { maxLength: 200 }),
    }));
  },
};

function serpTimeRange(days) {
  if (days <= 1) return "qdr:d";
  if (days <= 7) return "qdr:w";
  if (days <= 31) return "qdr:m";
  return "qdr:y";
}

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

function extractDateFromSnippet(snippet) {
  const m = String(snippet || "").match(/\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{4})\b/i);
  if (!m) return null;
  const date = new Date(Date.UTC(Number(m[3]), MONTHS[m[2].toLowerCase()], Number(m[1])));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function hashish(str) {
  let h = 0;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36);
}
