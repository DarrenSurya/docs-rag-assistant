import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunkMarkdown } from '../src/chunker.js';
import { Retriever, tokenize } from '../src/retriever.js';
import { ask, buildIndex, buildUserPrompt, NO_ANSWER } from '../src/rag.js';
import { complete } from '../src/llm.js';
import { estimateCostUsd } from '../src/metrics.js';

const index = buildIndex('docs');
const noLog = { log: () => {}, env: { LLM_PROVIDER: 'mock' } };

test('chunker: one chunk per section, heading kept', () => {
  const chunks = chunkMarkdown('x.md', '# T\n\n## A\nalpha text.\n\n## B\nbeta text.');
  assert.equal(chunks.length, 2);
  assert.deepEqual(chunks.map((c) => c.heading), ['A', 'B']);
});

test('chunker: long sections are split with overlap', () => {
  const body = Array.from({ length: 300 }, (_, i) => `w${i}`).join(' ');
  const chunks = chunkMarkdown('x.md', `# T\n\n## Long\n${body}`, { maxWords: 100, overlap: 10 });
  assert.ok(chunks.length >= 3);
  assert.ok(chunks[1].text.startsWith('w90'));
});

test('tokenize: drops stop words and light-stems plurals', () => {
  assert.deepEqual(tokenize('What are the plans?'), ['plan']);
});

test('retriever: finds the pricing chunk for a pricing question', () => {
  const [top] = index.search('How much does the Pro plan cost?', 3);
  assert.equal(top.chunk.source, 'billing.md');
  assert.equal(top.chunk.heading, 'Plans');
});

test('retriever: returns nothing for unrelated words', () => {
  assert.deepEqual(new Retriever().search('anything', 3), []);
});

test('ask: answers from the docs and returns sources + usage', async () => {
  const r = await ask(index, 'How long are deleted projects kept before permanent deletion?', noLog);
  assert.match(r.answer, /14 days/);
  assert.equal(r.sources[0].source, 'security.md');
  assert.ok(r.latencyMs >= 0);
});

test('ask: abstains without calling the LLM when the docs do not cover it', async () => {
  const calls = [];
  const r = await ask(index, 'Who is the CEO of the company?', { env: { LLM_PROVIDER: 'mock' }, log: (e) => calls.push(e) });
  assert.equal(r.answer, NO_ANSWER);
  assert.equal(calls[0].llmCalled, false);
});

test('prompt: contains numbered passages and the question', () => {
  const hits = index.search('refund monthly', 2);
  const p = buildUserPrompt('refund monthly?', hits);
  assert.match(p, /\[1\]/);
  assert.match(p, /Question: refund monthly\?/);
});

test('llm: real providers require key and model (fails before any network call)', async () => {
  await assert.rejects(() => complete({ system: 's', user: 'u' }, { LLM_PROVIDER: 'anthropic' }), /LLM_API_KEY/);
});

test('llm: unknown provider is rejected', async () => {
  await assert.rejects(() => complete({ system: 's', user: 'u' }, { LLM_PROVIDER: 'nope', LLM_API_KEY: 'k', LLM_MODEL: 'm' }), /Unknown LLM_PROVIDER/);
});

test('cost: computed from per-million-token prices', () => {
  assert.equal(estimateCostUsd(1_000_000, 500_000, { LLM_PRICE_IN_PER_MTOK: '1', LLM_PRICE_OUT_PER_MTOK: '2' }), 2);
});
