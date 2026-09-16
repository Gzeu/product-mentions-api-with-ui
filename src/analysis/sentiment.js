import { normalizeWhitespace } from "../lib/text.js";

/**
 * Lexicon-based sentiment with negation + intensifier handling.
 *
 * Deliberately dependency-free and deterministic: agents get the same label
 * for the same text every time, with no per-call model cost. The scores are a
 * compact AFINN-style subset tuned for product-review language.
 */
const LEXICON = {
  // Strong positive
  amazing: 5, awesome: 5, outstanding: 5, flawless: 5, perfect: 5, phenomenal: 5,
  exceptional: 5, superb: 5, fantastic: 4, incredible: 4, brilliant: 4, delighted: 4,
  love: 4, loves: 4, loved: 4, obsessed: 4, best: 4, gorgeous: 4, stunning: 4,
  // Positive
  excellent: 3, great: 3, wonderful: 3, recommend: 3, recommended: 3, worth: 3,
  impressed: 3, impressive: 3, pleased: 3, happy: 3, solid: 3, reliable: 3, durable: 3,
  comfortable: 3, smooth: 3, sturdy: 3, premium: 3, quality: 3, fast: 2, quick: 2,
  good: 2, nice: 2, better: 2, improved: 2, improvement: 2, upgrade: 2, easy: 2,
  convenient: 2, worthit: 3, bargain: 3, affordable: 3, value: 2, tasty: 2, helpful: 2,
  pleasant: 2, enjoy: 2, enjoyed: 2, works: 1, fine: 1, okay: 1, decent: 1, cool: 1,
  like: 1, liked: 2, likes: 1, satisfied: 2, efficient: 2, sleek: 2, quiet: 1,
  accurate: 2, sturdy: 3, exceeded: 3, win: 2, winner: 3, treasure: 3, gem: 3,
  // Negative
  bad: -2, poor: -2, worse: -3, worst: -4, terrible: -4, awful: -4, horrible: -4,
  dreadful: -4, unacceptable: -4, disappointing: -3, disappointed: -3, disappointment: -3,
  useless: -3, junk: -3, garbage: -4, trash: -4, scam: -4, fraud: -4, rip: -2,
  overpriced: -3, expensive: -1, cheap: -2, flimsy: -3, broke: -3, broken: -3,
  defective: -3, faulty: -3, fail: -3, failed: -3, failure: -3, leaking: -3, leaks: -3,
  cracked: -3, stopped: -2, died: -3, dead: -3, returned: -2, return: -1, refund: -2,
  complaint: -2, complained: -2, problem: -2, problems: -2, issue: -2, issues: -2,
  annoying: -2, frustrating: -3, frustrated: -3, regret: -3, hated: -3, hate: -3,
  ugly: -2, slow: -2, loud: -2, noisy: -2, heavy: -1, uncomfortable: -2, painful: -2,
  difficult: -2, confusing: -2, unclear: -1, unreliable: -3, inconsistent: -2,
  mediocre: -2, underwhelming: -2, mislead: -3, misleading: -3, misled: -3,
  waste: -3, wasted: -3, stopper: -1, flaw: -2, flawed: -3, damaged: -3,
  missing: -2, late: -1, delay: -1, delayed: -2, canceled: -2, cancelled: -2,
  rude: -3, unhelpful: -3, unsafe: -4, dangerous: -4, hazard: -4,
  toxic: -3, burned: -3, burns: -3, melted: -3, glitchy: -3, buggy: -3,
  crashes: -3, crashed: -3, freezes: -2, deceptive: -3,
  // Question / informational neutrals stay out of the lexicon on purpose.
};

const NEGATORS = new Set([
  "not", "no", "never", "none", "cannot", "cant", "can't", "dont", "don't", "didnt",
  "didn't", "doesnt", "doesn't", "isnt", "isn't", "wasnt", "wasn't", "without",
  "hardly", "barely", "scarcely", "lack", "lacks", "lacking", "nor", "neither",
]);

const INTENSIFIERS = {
  very: 1.5, really: 1.5, extremely: 1.8, incredibly: 1.8, super: 1.5, so: 1.3,
  totally: 1.4, absolutely: 1.6, completely: 1.5, highly: 1.4, insanely: 1.7,
  quite: 1.2, pretty: 1.2, somewhat: 0.7, slightly: 0.6, barely: 0.5, kinda: 0.7,
};

const NEGATION_WINDOW = 3;

function tokensOf(text) {
  return normalizeWhitespace(text)
    .toLowerCase()
    .replace(/[’]/g, "'")
    .split(/[^a-z0-9'\-]+/)
    .filter(Boolean);
}

function lookup(token) {
  if (LEXICON[token] !== undefined) return LEXICON[token];
  const compact = token.replace(/-/g, "");
  if (LEXICON[compact] !== undefined) return LEXICON[compact];
  return 0;
}

/**
 * @returns {{score:number, label:"positive"|"neutral"|"negative", positive:number, negative:number, hits:string[]}}
 *   `score` is normalized to roughly [-1, 1].
 */
export function analyzeSentiment(text) {
  const tokens = tokensOf(text);
  let raw = 0;
  let hits = 0;
  const matched = [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    let weight = lookup(token);
    if (weight === 0) continue;

    let multiplier = 1;

    // intensifier directly before (or one word before)
    const prev = tokens[i - 1];
    const prev2 = tokens[i - 2];
    const intens = INTENSIFIERS[prev] ?? INTENSIFIERS[prev2];
    if (intens) multiplier *= intens;

    // negation within the window before the term
    for (let j = Math.max(0, i - NEGATION_WINDOW); j < i; j++) {
      if (NEGATORS.has(tokens[j])) {
        multiplier *= -0.85;
        break;
      }
    }

    // "no problem(s)" / "not a single issue" are praise, not complaints.
    if (multiplier < 0 && (token === "problem" || token === "problems" || token === "issue" || token === "issues" || token === "complaint" || token === "complaints")) {
      weight = Math.abs(weight) * 1.5;
      multiplier = Math.abs(multiplier);
    }

    raw += weight * multiplier;
    hits++;
    matched.push(token);
  }

  const normalized = Math.max(-1, Math.min(1, raw / Math.max(4, Math.sqrt(hits * 9))));

  let label = "neutral";
  if (normalized >= 0.18) label = "positive";
  else if (normalized <= -0.18) label = "negative";

  return {
    score: Number(normalized.toFixed(4)),
    label,
    positive: matched.filter((t) => lookup(t) > 0).length,
    negative: matched.filter((t) => lookup(t) < 0).length,
    hits: [...new Set(matched)].slice(0, 12),
  };
}

export const SENTIMENT_LEXICON_SIZE = Object.keys(LEXICON).length;
