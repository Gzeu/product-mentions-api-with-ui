import { config } from "../config.js";
import { requestJson } from "../lib/http.js";
import { cleanText, hostnameOf, toIsoDate } from "../lib/text.js";

const ENDPOINT = "https://api.exa.ai/search";

export const exaSource = {
  name: "web",
  provider: "exa",
  costKey: "web",

  isConfigured() {
    return Boolean(config.exaApiKey);
  },

  async search({ query, days, maxResults = 8, tag = "web" }) {
    const startPublishedDate = new Date(Date.now() - days * 86400_000).toISOString();

    const body = {
      query,
      numResults: Math.min(20, Math.max(3, maxResults)),
      type: "auto",
      startPublishedDate,
      contents: { text: { maxCharacters: 800 } },
    };

    const { data } = await requestJson(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": config.exaApiKey,
      },
      body: JSON.stringify(body),
      source: "exa",
      retries: 1,
    });

    const results = Array.isArray(data?.results) ? data.results : [];
    return results.map((r) => ({
      id: `web:${hostnameOf(r.url) || "web"}:${hashish(r.url)}`,
      text: cleanText(r.text || r.title || ""),
      source: tag,
      date: toIsoDate(r.publishedDate),
      url: r.url || null,
      author: r.author || hostnameOf(r.url),
      engagement: 0,
      provider: "exa",
      _title: cleanText(r.title || "", { maxLength: 200 }),
    }));
  },
};

function hashish(str) {
  let h = 0;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36);
}
