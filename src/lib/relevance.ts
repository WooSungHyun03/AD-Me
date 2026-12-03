// Product/audience keywords used to pick and explain recommendation candidates (rule-based, no model).
const STOP = new Set([
  "있는", "하는", "위한", "대한", "그리고", "또는", "제품", "상품", "서비스", "브랜드", "고객", "타깃", "사람", "사람들", "분들", "20대", "30대", "40대",
  "the", "and", "for", "with", "of", "to", "a", "an",
]);
const PARTICLE = /(으로|에서|에게|까지|부터|처럼|보다|이나|이며|이고|입니다|하고|같은|은|는|이|가|을|를|의|에|와|과|도|로|만)$/;

export function keywordsFrom(...texts: string[]): string[] {
  const out: string[] = [];
  for (const text of texts) {
    for (const raw of text.toLowerCase().split(/[^0-9a-z가-힣]+/)) {
      let word = raw;
      if (word.length > 2) word = word.replace(PARTICLE, "");
      if (word.length < 2 || /^[0-9]+$/.test(word) || /^[0-9]+대$/.test(word) || STOP.has(word) || out.includes(word)) continue;
      out.push(word);
    }
  }
  return out.slice(0, 12);
}

// Keywords found in the candidate's public text; longer keywords count for more.
export function relevance(keywords: string[], text: string) {
  const haystack = text.toLowerCase();
  const hits = keywords.filter((word) => haystack.includes(word));
  return { hits, score: hits.reduce((sum, word) => sum + Math.min(word.length, 4), 0) };
}

// The only values passed on to the AI: short Korean/Latin words, never numbers or contact details.
export const safeKeyword = (word: string) => /^[가-힣A-Za-z][가-힣A-Za-z ·_-]{0,49}$/.test(word) && word.length >= 2;
