import { readFileSync, writeFileSync } from 'node:fs';
import { ask, buildIndex, NO_ANSWER } from '../src/rag.js';

/**
 * Accuracy eval over eval/questions.json. Three numbers:
 *  - retrieval hit@k: was the right document among the retrieved sources?
 *  - answer match: does the answer contain the expected fact (case-insensitive substring)?
 *  - abstain rate: for questions NOT in the docs, did the system say "I don't know"?
 * Substring matching is crude on purpose: cheap, deterministic, no second LLM needed. See README for limits.
 */
const questions = JSON.parse(readFileSync(new URL('./questions.json', import.meta.url), 'utf8'));
const retriever = buildIndex('docs');
const provider = process.env.LLM_PROVIDER ?? 'mock';
const rows = [];
let tokensIn = 0, tokensOut = 0, cost = 0;

for (const item of questions) {
  const r = await ask(retriever, item.q, { log: () => {} });
  tokensIn += r.usage.inputTokens; tokensOut += r.usage.outputTokens; cost += r.usage.costUsd;
  if (item.unanswerable) {
    rows.push({ ...item, ok: r.answer.includes(NO_ANSWER), hit: null, answer: r.answer, ms: r.latencyMs });
  } else {
    const hit = r.sources.some((s) => s.source === item.source);
    const match = r.answer.toLowerCase().includes(item.expect.toLowerCase());
    rows.push({ ...item, ok: match, hit, answer: r.answer, ms: r.latencyMs });
  }
}

const answerable = rows.filter((r) => !r.unanswerable);
const unans = rows.filter((r) => r.unanswerable);
const pct = (n, d) => (d ? `${((n / d) * 100).toFixed(0)}% (${n}/${d})` : 'n/a');
const summary = {
  provider,
  retrievalHitAtK: pct(answerable.filter((r) => r.hit).length, answerable.length),
  answerMatch: pct(answerable.filter((r) => r.ok).length, answerable.length),
  abstainOnUnanswerable: pct(unans.filter((r) => r.ok).length, unans.length),
};

const md = [
  `# Eval results (provider: ${provider})`,
  '',
  `- Retrieval hit@k: **${summary.retrievalHitAtK}**`,
  `- Answer match: **${summary.answerMatch}**`,
  `- Abstains when the answer is not in the docs: **${summary.abstainOnUnanswerable}**`,
  `- Tokens in/out: ${tokensIn}/${tokensOut}, estimated cost: $${cost.toFixed(4)}`,
  '',
  '| # | Question | Retrieved right doc | Pass | Answer |',
  '|---|---|---|---|---|',
  ...rows.map((r, i) => `| ${i + 1} | ${r.q} | ${r.hit === null ? '-' : r.hit ? 'yes' : 'no'} | ${r.ok ? 'PASS' : 'FAIL'} | ${r.answer.replace(/\|/g, '/').replace(/\n/g, ' ')} |`),
  '',
].join('\n');

writeFileSync(new URL(`./results-${provider}.md`, import.meta.url), md);
console.log(md);
if (summary.retrievalHitAtK.startsWith('100%') === false) process.exitCode = 0; // report only; thresholds are a CI policy decision
