import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { ask, buildIndex } from './rag.js';
import { summarize } from './metrics.js';

const retriever = buildIndex(process.env.DOCS_DIR ?? 'docs');
const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) throw Object.assign(new Error('Body too large'), { status: 413 });
  }
  try { return JSON.parse(raw || '{}'); } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}

export const server = createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(page); }
    if (req.method === 'GET' && req.url === '/health') return json(res, 200, { ok: true, chunks: retriever.docs.length, provider: process.env.LLM_PROVIDER ?? 'mock' });
    if (req.method === 'GET' && req.url === '/stats') return json(res, 200, summarize());
    if (req.method === 'POST' && req.url === '/ask') {
      const { question } = await readJson(req);
      if (typeof question !== 'string' || question.trim().length < 3 || question.length > 500) {
        return json(res, 400, { error: 'question must be a string of 3-500 characters' });
      }
      return json(res, 200, await ask(retriever, question.trim()));
    }
    json(res, 404, { error: 'not found' });
  } catch (err) {
    json(res, err.status ?? 502, { error: err.status ? err.message : 'upstream LLM error, see logs' });
  }
});

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const port = Number(process.env.PORT ?? 3000);
  server.listen(port, () => console.log(`docs-rag-assistant on http://localhost:${port} (provider=${process.env.LLM_PROVIDER ?? 'mock'})`));
}
