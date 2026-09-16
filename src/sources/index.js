import { redditSource } from "./reddit.js";
import { twitterSource } from "./twitter.js";
import { webSource, activeWebProvider } from "./web.js";

export const SOURCES = {
  reddit: redditSource,
  web: webSource,
  x: twitterSource,
};

export function sourceStatus() {
  return {
    reddit: {
      configured: true,
      mode: redditSource.usesCredentials() ? "oauth" : "public-json",
      note: redditSource.usesCredentials()
        ? "OAuth client-credentials flow."
        : "Anonymous .json endpoints — add REDDIT_CLIENT_ID/SECRET for production reliability.",
    },
    web: {
      configured: webSource.isConfigured(),
      provider: activeWebProvider()?.provider ?? null,
      note: webSource.isConfigured()
        ? undefined
        : "Set TAVILY_API_KEY, EXA_API_KEY or SERPAPI_API_KEY to enable web mentions.",
    },
    x: {
      configured: twitterSource.isConfigured(),
      note: twitterSource.isConfigured()
        ? undefined
        : "Set TWITTER_BEARER_TOKEN to enable (requires a paid X API tier).",
    },
  };
}

export { redditSource, twitterSource, webSource, activeWebProvider };
