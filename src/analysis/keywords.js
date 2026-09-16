const STOPWORDS = new Set(
  `a about above after again against all am an and any are aren't as at be because been before being below between both but by can't cannot could couldn't did didn't do does doesn't doing don't down during each few for from further had hadn't has hasn't have haven't having he he'd he'll he's her here here's hers herself him himself his how how's i i'd i'll i'm i've if in into is isn't it it's its itself let's me more most mustn't my myself no nor not of off on once only or other ought our ours ourselves out over own same shan't she she'd she'll she's should shouldn't so some such than that that's the their theirs them themselves then there there's these they they'd they'll they're they've this those through to too under until up very was wasn't we we'd we'll we're we've were weren't what what's when when's where where's which while who who's whom why why's with won't would wouldn't you you'd you'll you're you've your yours yourself yourselves
  also just really much many still even get got gets getting one two like really thing things think thought know knows going go went want wanted need needs needed use used using buy bought buying purchase purchased order ordered try tried trying seem seems take takes make makes made way lot lots bit good bad better best worse worst review reviews thanks thank please hi hey yeah yes ok okay sure maybe actually basically honestly literally pretty quite rather something anything everything anyone someone everybody maybe would could should
  im ive dont doesnt didnt cant wont youre theyre thats whats doesnt havent hasnt wasnt isnt arent wouldnt couldnt shouldnt`
    .split(/\s+/)
    .filter(Boolean),
);

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^a-z0-9'\- ]+/g, " ")
    .split(/\s+/)
    .map((t) => t.replace(/^['\-]+|['\-]+$/g, ""))
    .filter(Boolean);
}

/**
 * Ranked unigrams + bigrams from a corpus of mention texts.
 * @param {string[]} texts
 * @param {{limit?:number, productTokens?:string[]}} opts
 * @returns {{keyword:string, count:number}[]}
 */
export function extractKeywords(texts, { limit = 15, productTokens = [] } = {}) {
  const block = new Set(productTokens.map((t) => t.toLowerCase()));
  const unigrams = new Map();
  const bigrams = new Map();

  for (const text of texts) {
    const tokens = tokenize(text).filter((t) => t.length > 2);
    const kept = [];
    for (const tok of tokens) {
      if (STOPWORDS.has(tok) || /^\d+$/.test(tok)) continue;
      kept.push(tok);
      unigrams.set(tok, (unigrams.get(tok) || 0) + 1);
    }
    for (let i = 0; i < kept.length - 1; i++) {
      const bg = `${kept[i]} ${kept[i + 1]}`;
      bigrams.set(bg, (bigrams.get(bg) || 0) + 1);
    }
  }

  const collect = (minCount) => {
    const scored = [];

    for (const [word, count] of unigrams) {
      if (count < minCount) continue;
      if (block.has(word)) continue;
      // Mild dampener for tokens that are substrings of the product name so
      // generic brand words don't dominate the list.
      const penalty = productTokens.some((p) => p.includes(word)) ? 0.4 : 1;
      scored.push({ keyword: word, count, score: count * penalty });
    }

    for (const [phrase, count] of bigrams) {
      if (count < minCount) continue;
      const [a, b] = phrase.split(" ");
      if (block.has(a) && block.has(b)) continue;
      // A bigram touching the product name ("desk three") is usually an
      // artefact of joining across removed stopwords, so it has to earn its
      // place by repeating.
      const touchesProduct = block.has(a) || block.has(b);
      if (touchesProduct && count < 3) continue;
      // Bigrams are more informative per unit of counting.
      scored.push({ keyword: phrase, count, score: count * 1.6 });
    }

    scored.sort((x, y) => y.score - x.score || y.count - x.count || x.keyword.localeCompare(y.keyword));

    const out = [];
    const seen = new Set();
    const usedWords = new Set();

    for (const item of scored) {
      if (out.length >= limit) break;
      if (seen.has(item.keyword)) continue;
      const parts = item.keyword.split(" ");
      // Skip a bigram whose two words are already represented as unigrams —
      // it adds no new information, just noise.
      if (parts.length === 2 && parts.every((p) => usedWords.has(p))) continue;
      out.push({ keyword: item.keyword, count: item.count });
      seen.add(item.keyword);
      parts.forEach((p) => usedWords.add(p));
    }

    return out;
  };

  // Prefer terms that repeat; for low-volume niches fall back to singletons so
  // the field is never uselessly empty.
  const strong = collect(2);
  return strong.length > 0 ? strong : collect(1).slice(0, Math.min(limit, 8));
}

export function tokenizeProduct(product) {
  return tokenize(product).filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

export { STOPWORDS };
