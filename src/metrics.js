import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

const LOG_FILE = process.env.REQUEST_LOG ?? 'logs/requests.jsonl';

export function estimateCostUsd(inputTokens, outputTokens, env = process.env) {
  const inP = Number(env.LLM_PRICE_IN_PER_MTOK ?? 0);
  const outP = Number(env.LLM_PRICE_OUT_PER_MTOK ?? 0);
  return (inputTokens * inP + outputTokens * outP) / 1_000_000;
}

/** Appends one JSON line per request. The question is logged; the API key and full prompts are not. */
export function logRequest(entry, file = LOG_FILE) {
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n');
}

export function summarize(file = LOG_FILE) {
  if (!existsSync(file)) return { requests: 0 };
  const rows = readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const lat = rows.map((r) => r.latencyMs).sort((a, b) => a - b);
  const pct = (p) => lat[Math.min(lat.length - 1, Math.floor((p / 100) * lat.length))] ?? 0;
  return {
    requests: rows.length,
    llmCalls: rows.filter((r) => r.llmCalled).length,
    skippedLowScore: rows.filter((r) => !r.llmCalled).length,
    inputTokens: rows.reduce((s, r) => s + (r.inputTokens ?? 0), 0),
    outputTokens: rows.reduce((s, r) => s + (r.outputTokens ?? 0), 0),
    costUsd: Number(rows.reduce((s, r) => s + (r.costUsd ?? 0), 0).toFixed(6)),
    latencyMs: { p50: pct(50), p95: pct(95) },
    errors: rows.filter((r) => r.error).length,
  };
}
