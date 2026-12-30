// Small-corpus explicit semantic analysis: each visible passage is one
// dimension. Words that occur in the same guides have similar embeddings.
const stop = new Set(`a an the this that for and or but from of to at with in on by about
  is are am be was it i i'm my me you your we us do does did should can could would
  what why who when where how any there have has need want like get use find open
  show tell please help fitlife app page go take give some more`.split(/\s+/));
const concepts = new Map();
for (const family of [
  'senior elderly elder older ageing aging geriatric', 'balance stability steadiness',
  'sleep insomnia sleeping bedtime sleeplessness', 'hydration water hydrate drinking fluids',
  'workout training exercise exercising fitness', 'nutrition diet dietary', 'meal food eating',
  'photo image picture', 'cancel cancellation unsubscribe', 'register signup registration',
  'login signin', 'logout signout', 'preference setting', 'equipment gear',
  'coach coaching', 'doctor clinician physician', 'progress trend', 'support contact',
  'stress anxiety anxious', 'digestion digestive', 'headache headaches', 'remedy remedies',
  'tracking track logging log', 'calorie calories kcal', 'safety safe', 'gentle easy',
]) {
  const words = family.split(' ');
  const key = tokens(words[0])[0];
  for (const word of words) for (const token of tokens(word)) concepts.set(token, key);
}

function tokens(text) {
  const words = text.normalize('NFKC').toLowerCase().replace(/\bsign[ -](in|out|up)\b/g, 'sign$1')
    .match(/[\p{L}\p{N}']+/gu) ?? [];
  return words.filter(w => w.length > 1 && !stop.has(w)).map(w =>
    w.length > 4 && !/(ss|us|is)$/.test(w) ? w.replace(/s$/, '') : w);
}
const concept = word => concepts.get(word) ?? word;
const unique = values => [...new Set(values)];

export function features({ title, keywords, text }) {
  const headings = unique(tokens(title));
  const labels = unique([...headings, ...tokens(keywords.join(' '))]);
  const words = unique([...labels, ...tokens(text)]);
  const weights = new Map();
  for (const word of words) {
    const key = concept(word);
    const weight = headings.includes(word) ? 3 : labels.includes(word) ? 2 : 1;
    weights.set(key, Math.max(weight, weights.get(key) ?? 0));
  }
  return { words, headings, weights: [...weights] };
}

function normalize(vector) {
  const norm = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0)) || 1;
  return vector.map(v => v / norm);
}

export function buildSearch(passages) {
  const postings = new Map();
  passages.forEach(({ weights }, i) => {
    for (const [term, weight] of weights) {
      if (!postings.has(term)) postings.set(term, []);
      postings.get(term).push([i, weight]);
    }
  });
  function embed(weights) {
    const vector = new Float64Array(passages.length);
    for (const [term, weight] of weights) {
      const matches = postings.get(term);
      if (!matches) continue;
      const idf = Math.log(1 + passages.length / matches.length);
      for (const [i, strength] of matches) vector[i] += weight * strength * idf;
    }
    return normalize(vector);
  }
  const vectors = passages.map(p => embed(p.weights));
  return (question, limit) => {
    const words = unique(tokens(question.slice(0, 2000)));
    if (!words.length) return [];
    const terms = unique(words.map(concept));
    const query = embed(terms.map(term => [term, 1]));
    const ranked = [];
    passages.forEach(({ doc, weights, words: vocabulary, headings }, i) => {
      if (!query[i]) return;
      const fields = new Map(weights);
      const matched = terms.filter(term => fields.has(term));
      const coverage = matched.length / terms.length;
      if (coverage < 0.4) return;
      const lexical = words.filter(word => vocabulary.includes(word)).length / words.length;
      const cosine = vectors[i].reduce((sum, value, j) => sum + query[j] * value, 0);
      const prominence = matched.reduce((sum, term) => sum + fields.get(term), 0) / (3 * terms.length);
      const exact = headings.length === words.length && headings.every((w, j) => w === words[j]);
      const score = 0.30 * cosine + 0.25 * coverage + 0.20 * lexical + 0.20 * prominence + (exact ? 0.05 : 0);
      if (score >= 0.30) ranked.push({ ...doc, score: Number(score.toFixed(4)) });
    });
    ranked.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    const seen = new Set();
    return ranked.filter(hit => !seen.has(hit.path) && seen.add(hit.path)).slice(0, limit);
  };
}
