/**
 * BM25 retriever (lexical, no embeddings, no network).
 * Trade-off: zero cost and fully deterministic, but it cannot match paraphrases ("cancel" vs "terminate").
 * The Retriever interface (add / search) is small on purpose so an embedding-based one can replace it.
 */
const STOP = new Set(('a an and are as at be by can do does for from how i in is it of on or that the this to was what when which who will with you your my we our').split(' '));

export function tokenize(text) {
  return (text.toLowerCase().match(/[a-z0-9$]+/g) ?? []).filter((t) => !STOP.has(t)).map(stem);
}

// Very light stemmer: enough to match "plans"/"plan", "refunded"/"refund".
function stem(t) {
  return t.replace(/(ing|ed|es|s)$/, (m, _s, off) => (off >= 3 ? '' : m));
}

export class Retriever {
  constructor({ k1 = 1.5, b = 0.75 } = {}) {
    this.k1 = k1;
    this.b = b;
    this.docs = [];
    this.df = new Map();
    this.avgLen = 0;
  }

  add(chunks) {
    for (const chunk of chunks) {
      const tokens = tokenize(`${chunk.heading} ${chunk.text}`);
      const tf = new Map();
      for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
      this.docs.push({ chunk, tf, len: tokens.length });
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
    }
    this.avgLen = this.docs.reduce((s, d) => s + d.len, 0) / (this.docs.length || 1);
  }

  search(query, k = 3) {
    const q = tokenize(query);
    const n = this.docs.length;
    const scored = this.docs.map(({ chunk, tf, len }) => {
      let score = 0;
      for (const t of q) {
        const f = tf.get(t);
        if (!f) continue;
        const df = this.df.get(t);
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        score += idf * ((f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * len) / this.avgLen)));
      }
      return { chunk, score };
    });
    return scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, k);
  }
}
