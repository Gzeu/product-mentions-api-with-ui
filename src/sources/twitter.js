import { config } from "../config.js";
import { requestJson } from "../lib/http.js";
import { cleanText, toIsoDate } from "../lib/text.js";

const ENDPOINT = "https://api.twitter.com/2/tweets/search/recent";

export const twitterSource = {
  name: "x",
  provider: "twitter",
  costKey: "twitter",

  isConfigured() {
    return Boolean(config.twitterBearerToken);
  },

  async fetch({ product, days, limit }) {
    const maxResults = Math.min(100, Math.max(10, Math.ceil(limit / 2)));

    const query = `("${product}") (review OR problem OR worth it OR recommend OR complaint) -is:retweet -is:reply lang:en`;

    const params = new URLSearchParams({
      query,
      max_results: String(maxResults),
      "tweet.fields": "created_at,public_metrics,lang,author_id",
    });

    if (days <= 1) params.set("start_time", new Date(Date.now() - 86400_000).toISOString());

    const { data } = await requestJson(`${ENDPOINT}?${params}`, {
      headers: {
        Authorization: `Bearer ${config.twitterBearerToken}`,
        Accept: "application/json",
      },
      source: "twitter",
      retries: 0,
    });

    const tweets = Array.isArray(data?.data) ? data.data : [];
    const cutoff = Date.now() - days * 86400_000;

    return tweets
      .filter((t) => {
        const ts = Date.parse(t.created_at || "");
        return Number.isFinite(ts) ? ts >= cutoff : true;
      })
      .map((t) => ({
        id: `x:${t.id}`,
        text: cleanText(t.text),
        source: "x",
        date: toIsoDate(t.created_at),
        url: `https://x.com/i/web/status/${t.id}`,
        author: t.author_id ? `x:${t.author_id}` : null,
        engagement:
          (Number(t.public_metrics?.like_count) || 0) +
          (Number(t.public_metrics?.retweet_count) || 0) * 2 +
          (Number(t.public_metrics?.reply_count) || 0),
        provider: "twitter",
      }));
  },
};
