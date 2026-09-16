import assert from "node:assert/strict";
import { test } from "node:test";

const { analyzeSentiment } = await import("../src/analysis/sentiment.js");
const { classifyMention } = await import("../src/analysis/classify.js");
const { extractKeywords, tokenizeProduct } = await import("../src/analysis/keywords.js");
const { normalizeItems, isRelevant } = await import("../src/services/orchestrator.js");
const { buildResponse } = await import("../src/analysis/aggregate.js");

test("sentiment: praise is positive, complaints are negative", () => {
  assert.equal(analyzeSentiment("This is amazing, I love it, best purchase ever").label, "positive");
  assert.equal(analyzeSentiment("Total waste of money, broke after two weeks. Terrible.").label, "negative");
  assert.equal(analyzeSentiment("It arrived on a Tuesday.").label, "neutral");
});

test("sentiment: negation flips polarity", () => {
  const good = analyzeSentiment("The build quality is good");
  const bad = analyzeSentiment("The build quality is not good");
  assert.ok(good.score > 0, "expected positive score");
  assert.ok(bad.score < good.score, "negation should lower the score");
});

test("sentiment: 'no problems' counts as praise, not a complaint", () => {
  const { score, label } = analyzeSentiment("Six months in and no problems at all");
  assert.ok(score >= 0, `expected non-negative score, got ${score}`);
  assert.notEqual(label, "negative");
});

test("classify: questions win over sentiment", () => {
  const text = "Does anyone know if this standing desk wobbles at full height?";
  const s = analyzeSentiment(text);
  assert.equal(classifyMention(text, s).category, "question");
});

test("classify: complaints and praise", () => {
  const complaint = "The motor died after three months and customer service ignored me.";
  assert.equal(classifyMention(complaint, analyzeSentiment(complaint)).category, "complaint");

  const praise = "Worth every penny, highly recommend it.";
  assert.equal(classifyMention(praise, analyzeSentiment(praise)).category, "praise");
});

test("keywords: drops stopwords and product tokens, keeps bigrams", () => {
  const texts = [
    "the motor wobble is the worst part of the motor",
    "motor wobble again, motor is loud",
    "assembly was easy but motor wobble ruins it",
  ];
  const keywords = extractKeywords(texts, { limit: 5, productTokens: ["desk"] });
  const words = keywords.map((k) => k.keyword);
  assert.ok(words.includes("motor"), `expected 'motor' in ${words}`);
  assert.ok(words.includes("wobble"), `expected 'wobble' in ${words}`);
  assert.ok(!words.includes("the"), "stopwords must be filtered");
});

test("relevance filter keeps product mentions and drops noise", () => {
  assert.equal(isRelevant("my new standing desk is great", "standing desk", tokenizeProduct("standing desk")), true);
  assert.equal(isRelevant("unrelated article about gardening", "standing desk", tokenizeProduct("standing desk")), false);
});

test("normalizeItems: dedupes, cleans and classifies", () => {
  const items = normalizeItems(
    [
      {
        id: "a",
        text: "<p>The motor died after a month.</p>",
        source: "reddit",
        date: new Date().toISOString(),
        url: "https://example.com/a",
        engagement: 5,
        _title: "Standing desk motor failure",
      },
      {
        id: "b",
        text: "The motor died after a month.",
        source: "web",
        date: new Date().toISOString(),
        url: "https://example.com/a",
      },
      { id: "c", text: "hi", source: "web", date: new Date().toISOString(), url: "https://example.com/c" },
      {
        id: "d",
        text: "Old mention about a standing desk",
        source: "web",
        date: new Date(Date.now() - 400 * 86400_000).toISOString(),
        url: "https://example.com/d",
      },
    ],
    { product: "standing desk", days: 90 },
  );

  assert.equal(items.length, 1, JSON.stringify(items));
  assert.equal(items[0].category, "complaint");
  assert.ok(!items[0].text.includes("<p>"), "html must be stripped");
});

test("aggregate: percentages sum to 100 and arrays never overlap", () => {
  const items = normalizeItems(
    [
      { text: "the standing desk broke after two weeks, very disappointed", source: "reddit", url: "u1", date: new Date().toISOString() },
      { text: "does anyone know if the standing desk wobbles?", source: "web", url: "u2", date: new Date().toISOString() },
      { text: "the standing desk is amazing, love it", source: "reddit", url: "u3", date: new Date().toISOString() },
      { text: "the standing desk arrived on tuesday", source: "web", url: "u4", date: new Date().toISOString() },
    ],
    { product: "standing desk", days: 90 },
  );

  const res = buildResponse({
    product: "standing desk",
    days: 90,
    limit: 50,
    items,
    sourcesUsed: ["reddit", "web"],
  });

  const pct = res.sentiment_summary;
  assert.equal(pct.positive + pct.neutral + pct.negative, 100);
  assert.equal(res.total_mentions, 4);

  const all = [...res.complaints, ...res.questions, ...res.praise, ...res.sample_posts];
  const urls = all.map((i) => i.url);
  assert.equal(new Set(urls).size, urls.length, "arrays must not overlap");
  assert.ok(res.top_keywords.length > 0);
});

test("aggregate: empty corpus is a valid response", () => {
  const res = buildResponse({ product: "nothing", days: 90, limit: 50, items: [], sourcesUsed: [] });
  assert.equal(res.total_mentions, 0);
  assert.deepEqual(res.sentiment_summary, { positive: 0, neutral: 0, negative: 0 });
  assert.deepEqual(res.complaints, []);
});
