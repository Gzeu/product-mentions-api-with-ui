import { config } from "../config.js";
import { requestJson } from "../lib/http.js";
import { cleanText, hostnameOf, toIsoDate } from "../lib/text.js";

const ENDPOINT = "https://api.tavily.com/search";

export const tavilySource = {
  name: "web",
  provider: "tavily",
  costKey: "web",

  isConfigured() {
    return Boolean(config.tavilyApiKey);
  },

  /** @param {{query:string, days:number, maxResults:number, tag?:string}} args */
  async search({ query, days, maxResults = 8, tag = "web" }) {
    const body = {
      api_key: config.tavilyApiKey,
      query,
      search_depth: "basic",
      max_results: Math.min(20, Math.max(3, maxResults)),
      include_answer: false,
      include_raw_content: false,
      days: Math.min(365, Math.max(1, days)),
    };

    const { data } = await requestJson(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      source: "tavily",
      retries: 1,
    });

    const results = Array.isArray(data?.results) ? data.results : [];
    return results.map((r) => ({
      id: `web:${hostnameOf(r.url) || "web"}:${hashish(r.url)}`,
      text: cleanText(r.content || r.title || ""),
      source: tag,
      date: toIsoDate(r.published_date),
      url: r.url || null,
      author: hostnameOf(r.url),
      engagement: Number(r.score) || 0,
      provider: "tavily",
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
