/**
 * Deterministic sample data for sandbox keys.
 *
 * The shape is identical to real output — same fields, same ranges — so an
 * agent can develop and test against it and then flip to a live key without
 * changing any parsing code. Content is picked from a template pool using a
 * hash of the product name, so different products give different (but stable)
 * results.
 */

function seedFrom(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed) {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

const COMPLAINT_TEMPLATES = [
  "Bought the {p} three months ago and it stopped working last week. Support has not replied to two emails. Not sure I would buy again.",
  "The {p} arrived with a cracked housing. Returned it for a replacement and the second unit had the same issue.",
  "Honestly disappointed with the {p}. The build quality feels much cheaper than the photos suggest and it started rattling after a month.",
  "My {p} leaks if I do not tighten it just right. For the price that is a real design flaw.",
  "Do not buy the {p} if you need it for daily use. Mine died within six weeks and the warranty process was a nightmare.",
  "The {p} is fine at first but the app is buggy and disconnects constantly. Frustrating.",
  "Way overpriced for what the {p} actually does. I regret not reading the one-star reviews first.",
];

const QUESTION_TEMPLATES = [
  "Does anyone know if the {p} works with a 240V outlet? The listing is not clear and support did not answer.",
  "Is the {p} worth it compared to the cheaper alternative everyone talks about? Looking for advice before I buy.",
  "How long does the {p} usually last before it needs replacing? Trying to decide between this and a repair.",
  "Has anyone else had trouble with the {p} customer service? I am still waiting on a response.",
  "What is the difference between the {p} and the newer model? Which one should I get for a small apartment?",
  "Any recommendations for a {p} under $200 that actually lasts? Reading mixed things here.",
];

const PRAISE_TEMPLATES = [
  "Six months in with the {p} and it is still going strong. Zero issues so far, would buy again.",
  "The {p} exceeded my expectations. The build is solid, setup took five minutes and it just works.",
  "I was skeptical about the {p} but it genuinely replaced two other things I owned. Highly recommend.",
  "Best purchase this year. The {p} is quieter than I expected and the battery easily lasts a week.",
  "Customer service replaced my {p} no questions asked when the first one had a defect. Great experience overall.",
];

const NEUTRAL_TEMPLATES = [
  "Got the {p} last month. It does what it says, nothing remarkable either way.",
  "Comparing the {p} with the previous generation now that the prices dropped.",
  "Ordered the {p} on sale. Shipping took nine days which was longer than advertised.",
];

const REDDIT_SUBS = ["r/BuyItForLife", "r/productivity", "r/Frugal", "r/gadgets", "r/HomeImprovement", "r/HomeKit"];

const WEB_SITES = [
  { name: "trustpilot.com", path: "/review/" },
  { name: "reddit.com", path: "/r/" },
  { name: "youtube.com", path: "/watch?v=" },
  { name: "producthunt.com", path: "/posts/" },
  { name: "quora.com", path: "/What-do-people-think-of-" },
  { name: "medium.com", path: "/@" },
];

export function buildSandboxItems({ product, days, limit }) {
  const seed = seedFrom(product.toLowerCase());
  const rand = rng(seed);
  const slug = product.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "product";

  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const count = Math.max(18, Math.min(96, limit * 2));

  const items = [];
  const now = Date.now();

  for (let i = 0; i < count; i++) {
    const roll = rand();
    let category;
    let template;
    if (roll < 0.38) {
      category = "complaint";
      template = pick(COMPLAINT_TEMPLATES);
    } else if (roll < 0.62) {
      category = "question";
      template = pick(QUESTION_TEMPLATES);
    } else if (roll < 0.86) {
      category = "praise";
      template = pick(PRAISE_TEMPLATES);
    } else {
      category = "neutral";
      template = pick(NEUTRAL_TEMPLATES);
    }

    const daysAgo = Math.floor(rand() * Math.min(days, 120));
    const date = new Date(now - daysAgo * 86400_000).toISOString();
    const isReddit = rand() < 0.55;

    let url;
    let author;
    let source;
    if (isReddit) {
      source = "reddit";
      author = `u/sandbox_user_${100 + Math.floor(rand() * 800)}`;
      url = `https://www.reddit.com/${pick(REDDIT_SUBS)}/comments/${hashId(seed + i)}/${slug}_sandbox_${i}/`;
    } else {
      source = "web";
      const site = pick(WEB_SITES);
      author = site.name;
      url = `https://${site.name}${site.path}${slug}-sandbox-${hashId(seed + i)}`;
    }

    items.push({
      id: `sandbox:${source}:${i}`,
      text: template.replace(/\{p\}/g, product),
      source,
      date,
      url,
      author,
      engagement: Math.floor(rand() * 240),
      provider: "sandbox",
      _category: category,
    });
  }

  return items;
}

function hashId(n) {
  return (n * 2654435761 >>> 0).toString(36).padStart(6, "0").slice(0, 6);
}
