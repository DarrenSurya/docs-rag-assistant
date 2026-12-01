import { tokenize } from './retriever.js';

/**
 * One function, three providers. Every provider returns { text, inputTokens, outputTokens }.
 * Config comes from environment variables only (see .env.example); keys are never logged.
 */
export async function complete({ system, user, question, chunks }, env = process.env) {
  const provider = env.LLM_PROVIDER ?? 'mock';
  if (provider === 'mock') return mockComplete(question, chunks);
  if (!env.LLM_API_KEY || !env.LLM_MODEL) throw new Error('LLM_API_KEY and LLM_MODEL are required unless LLM_PROVIDER=mock');
  if (provider === 'anthropic') return anthropicComplete(system, user, env);
  if (provider === 'openai') return openaiComplete(system, user, env);
  throw new Error(`Unknown LLM_PROVIDER "${provider}"`);
}

async function anthropicComplete(system, user, env) {
  const res = await post('https://api.anthropic.com/v1/messages', {
    'x-api-key': env.LLM_API_KEY,
    'anthropic-version': '2023-06-01',
  }, { model: env.LLM_MODEL, max_tokens: 400, temperature: 0, system, messages: [{ role: 'user', content: user }] });
  return {
    text: (res.content ?? []).filter((p) => p.type === 'text').map((p) => p.text).join(''),
    inputTokens: res.usage?.input_tokens ?? 0,
    outputTokens: res.usage?.output_tokens ?? 0,
  };
}

async function openaiComplete(system, user, env) {
  const base = (env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const res = await post(`${base}/chat/completions`, { Authorization: `Bearer ${env.LLM_API_KEY}` }, {
    model: env.LLM_MODEL, max_tokens: 400, temperature: 0,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  });
  return {
    text: res.choices?.[0]?.message?.content ?? '',
    inputTokens: res.usage?.prompt_tokens ?? 0,
    outputTokens: res.usage?.completion_tokens ?? 0,
  };
}

async function post(url, headers, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    // Body can echo request details; keep it short and never include headers (they hold the key).
    throw new Error(`LLM request failed: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  }
  return res.json();
}

/**
 * Deterministic stand-in: returns the sentence of the best chunk that overlaps most with the question.
 * It makes the pipeline, tests and retrieval metrics runnable offline; it says nothing about model quality.
 */
function mockComplete(question, chunks) {
  const q = new Set(tokenize(question));
  let best = { score: -1, sentence: '' };
  for (const [i, c] of chunks.entries()) {
    for (const sentence of c.text.split(/(?<=[.!?])\s+/)) {
      const score = tokenize(sentence).filter((t) => q.has(t)).length - i * 0.01; // earlier (better) chunk wins ties
      if (score > best.score) best = { score, sentence };
    }
  }
  const text = best.sentence ? `${best.sentence} [1]` : "I don't know based on the provided documents.";
  return { text, inputTokens: 0, outputTokens: 0 };
}
