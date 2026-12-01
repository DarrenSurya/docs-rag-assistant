import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chunkMarkdown } from './chunker.js';
import { Retriever } from './retriever.js';
import { complete } from './llm.js';
import { estimateCostUsd, logRequest } from './metrics.js';

export const NO_ANSWER = "I don't know based on the provided documents.";

export const SYSTEM_PROMPT = [
  'You answer questions about a product using ONLY the numbered context passages.',
  'Rules:',
  '1. If the passages do not contain the answer, reply exactly: ' + NO_ANSWER,
  '2. Never use outside knowledge and never guess numbers, prices or limits.',
  '3. Keep the answer under 3 sentences and cite passages like [1] or [2].',
].join('\n');

export function buildIndex(docsDir) {
  const retriever = new Retriever();
  for (const file of readdirSync(docsDir).filter((f) => f.endsWith('.md'))) {
    retriever.add(chunkMarkdown(file, readFileSync(join(docsDir, file), 'utf8')));
  }
  return retriever;
}

export function buildUserPrompt(question, hits) {
  const context = hits.map((h, i) => `[${i + 1}] (${h.chunk.source} > ${h.chunk.heading})\n${h.chunk.text}`).join('\n\n');
  return `Context passages:\n${context}\n\nQuestion: ${question}`;
}

/**
 * Retrieve -> (guard) -> generate -> log.
 * Guard: when the best BM25 score is below MIN_SCORE the question is almost certainly not covered by the docs,
 * so we answer "I don't know" without calling the LLM (no cost, no chance of a made-up answer).
 */
export async function ask(retriever, question, { env = process.env, log = logRequest } = {}) {
  const started = performance.now();
  const topK = Number(env.TOP_K ?? 3);
  const minScore = Number(env.MIN_SCORE ?? 2.0);
  const hits = retriever.search(question, topK);
  const sources = hits.map((h) => ({ source: h.chunk.source, heading: h.chunk.heading, score: Number(h.score.toFixed(2)) }));
  const entry = { question, provider: env.LLM_PROVIDER ?? 'mock', topScore: sources[0]?.score ?? 0, llmCalled: false };

  try {
    if (!hits.length || hits[0].score < minScore) {
      return finish({ answer: NO_ANSWER, sources: [] });
    }
    const out = await complete({
      system: SYSTEM_PROMPT,
      user: buildUserPrompt(question, hits),
      question,
      chunks: hits.map((h) => h.chunk),
    }, env);
    Object.assign(entry, {
      llmCalled: true,
      inputTokens: out.inputTokens,
      outputTokens: out.outputTokens,
      costUsd: estimateCostUsd(out.inputTokens, out.outputTokens, env),
    });
    return finish({ answer: out.text.trim(), sources });
  } catch (err) {
    entry.error = err.message;
    finish({});
    throw err;
  }

  function finish(result) {
    entry.latencyMs = Math.round(performance.now() - started);
    log(entry);
    return { ...result, latencyMs: entry.latencyMs, usage: { inputTokens: entry.inputTokens ?? 0, outputTokens: entry.outputTokens ?? 0, costUsd: entry.costUsd ?? 0 } };
  }
}
