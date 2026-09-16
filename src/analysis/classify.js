import { normalizeWhitespace } from "../lib/text.js";

/**
 * A mention counts as a question if it ends in "?" or *starts* like a question.
 * Anchoring on the start (instead of "contains") is deliberate: "it was not
 * worth it" is a complaint, not a question — false positives here would poison
 * the `questions` array, which is the highest-intent field for agents.
 */
const LEADING_QUESTION_STARTERS = [
  "how do i", "how does", "how can i", "how much", "how long", "how often", "how come",
  "what do you", "what's the", "whats the", "what is the", "which one", "which is",
  "should i", "is it worth", "is this worth", "worth buying", "worth the price",
  "worth the money", "does anyone", "does the", "does this", "is there", "are there",
  "anyone else", "any recommendations", "any recs", "recommendations for", "looking for",
  "help me choose", "help me pick", "suggestions for", "anyone know", "can someone",
  "can anyone", "has anyone", "have anyone", "do you recommend", "what would you",
  "thoughts on", "opinions on", "is the", "are the", "why is", "why does", "where can i",
  "difference between", "any advice", "any suggestions", "recommend me", "recommend a",
];

const LEADING_QUESTION_WORD_RE =
  /^(recommend|advice|help|suggest|looking for|anyone|has anyone|thoughts|opinions|which|what|how|why|where|when|who|do you|does |is |are |can |should |would |any )/i;

const COMPLAINT_RE = [
  /\b(stopped working|broke after|broke within|fell apart|fell off|won't turn on|wont turn on|doesn't work|doesnt work|no longer works)\b/i,
  /\b(refund|returned it|sent it back|charge ?back|money ?back|customer service|warranty claim|out of warranty)\b/i,
  /\b(do not buy|don't buy|dont buy|avoid this|stay away|waste of money|not worth|overpriced|too expensive)\b/i,
  /\b(defect|defective|faulty|malfunction|malfunctioned|leak(?:s|ed|ing)?|crack(?:s|ed)|rust(?:s|ed)?)\b/i,
  /\b(disappointed|disappointing|regret|frustrat|nightmare|scam|fraud|misleading|lied)\b/i,
  /\b(within (?:a|two|three|2|3|6) (?:weeks|months)|after (?:a|two|three) (?:weeks|months))\b/i,
];

const PRAISE_RE = [
  /\b(game[- ]?changer|worth every (?:penny|dollar|cent)|highly recommend|can'?t recommend (?:it )?enough|love it|obsessed with)\b/i,
  /\b(blown away|exceeded my expectations|best purchase|best (?:thing|money) i've bought|no regrets)\b/i,
  /\b(works (?:great|perfectly|flawlessly)|still going strong|held up (?:great|well)|zero issues|no issues at all)\b/i,
];

/**
 * Decides how a mention should be filed.
 * Question wins over complaint/praise — agents usually want the questions
 * separately even when the question text also contains sentiment.
 */
export function classifyMention(text, sentiment) {
  const t = normalizeWhitespace(text);
  const lower = t.toLowerCase();
  const question = detectQuestion(t, lower);

  if (question) {
    return { category: "question", isQuestion: true };
  }

  const complaintHit = COMPLAINT_RE.some((re) => re.test(t));
  const praiseHit = PRAISE_RE.some((re) => re.test(t));

  if (sentiment.label === "negative" || (complaintHit && sentiment.label !== "positive")) {
    return { category: "complaint", isQuestion: false };
  }
  if (sentiment.label === "positive" || praiseHit) {
    return { category: "praise", isQuestion: false };
  }
  if (complaintHit) return { category: "complaint", isQuestion: false };
  if (praiseHit) return { category: "praise", isQuestion: false };

  return { category: "neutral", isQuestion: false };
}

function detectQuestion(text, lower) {
  if (text.includes("?")) return true;

  const head = lower.slice(0, 80).trim();
  if (!head) return false;

  // "Does anyone know if …", "How long does …", "Any recommendations for …"
  if (LEADING_QUESTION_STARTERS.some((s) => head.startsWith(s))) return true;
  if (LEADING_QUESTION_WORD_RE.test(head)) return true;

  return false;
}

export function categoryLabel(category) {
  switch (category) {
    case "complaint":
      return "complaints";
    case "question":
      return "questions";
    case "praise":
      return "praise";
    default:
      return "neutral";
  }
}
