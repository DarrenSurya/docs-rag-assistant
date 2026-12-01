# Docs RAG Assistant

A small retrieval-augmented question-answering service. It answers questions from a folder of Markdown docs, cites the passages it used, refuses to guess when the docs do not cover a question, and logs latency, tokens and estimated cost for every request. It ships with an automated accuracy eval.

Zero runtime dependencies (Node 22.9+ only). Works offline in `mock` mode, and with Anthropic or any OpenAI-compatible endpoint by changing three environment variables.

> The sample docs are a fictional product ("Northwind Cloud") written for this repo. No real company data is included.

## Quick start

```bash
npm test                 # 11 unit tests, no network, no key
npm run eval             # accuracy eval in mock mode, writes eval/results-mock.md
npm start                # http://localhost:3000  (UI + API)

curl -X POST localhost:3000/ask -H 'content-type: application/json' \
     -d '{"question":"How much does the Pro plan cost?"}'
curl localhost:3000/stats
```

Use a real model:

```bash
cp .env.example .env     # .env is git-ignored
# LLM_PROVIDER=anthropic   LLM_API_KEY=...   LLM_MODEL=<model id from your provider>
npm run eval             # writes eval/results-anthropic.md
```

## How it works

```
question
   |
   v
BM25 retrieval over doc chunks (top-k)           src/retriever.js
   |
   +-- best score < MIN_SCORE? --> "I don't know" (LLM is NOT called)   src/rag.js
   |
   v
prompt = rules + numbered passages + question    src/rag.js
   |
   v
LLM (mock | anthropic | openai-compatible)       src/llm.js
   |
   v
answer + sources + {tokens, cost, latency} --> logs/requests.jsonl   src/metrics.js
```

- **Chunking** (`src/chunker.js`): one chunk per `##` section so an FAQ answer stays together; long sections are split by words with overlap.
- **Prompt**: the model may use only the numbered passages, must cite them, and must reply with a fixed sentence when the answer is missing. `temperature: 0`.
- **API**: `POST /ask`, `GET /stats`, `GET /health`, plus a tiny UI at `/`. Input is validated (3-500 characters, 10 KB body cap) and upstream errors are not leaked to the client.

## Design decisions and trade-offs

| Decision | Why | Cost of the choice |
|---|---|---|
| **BM25 instead of embeddings** | No extra API, no vector DB, deterministic, free, easy to debug (you can see which words matched). Good fit for a small, keyword-rich docs set. | Cannot match paraphrases ("terminate my plan" vs "cancel"). With a larger or messier corpus I would add embeddings, or use hybrid BM25 + vectors. The `Retriever` interface (`add`, `search`) is small so it can be swapped. |
| **Score threshold before calling the LLM** | Questions the docs do not cover cost nothing and cannot produce an invented answer. | A fixed threshold is crude: too high and valid questions are refused, too low and weak matches reach the model. `MIN_SCORE` should be tuned on a real question set. |
| **Answer only from context + fixed refusal sentence** | Makes "not in the docs" machine-checkable, which the eval uses. | Slightly rigid answers; the model cannot combine docs with general knowledge. |
| **One thin provider layer, no SDK** | `fetch` only: no dependencies, same code path for Anthropic and OpenAI-style APIs. | No streaming, no automatic retries or backoff. A production service should add both (a retry with exponential backoff on 429/5xx is the first thing I would add). |
| **Mock provider** | Tests and CI run without a key or network. | The mock is an extractive stub, so mock results say nothing about model quality (see below). |
| **Cost from configured prices** | Prices change; hard-coding them would silently go stale. | You must set `LLM_PRICE_*` yourself or cost shows as 0. |

## Evaluation

`npm run eval` runs `eval/questions.json` (9 answerable and 3 unanswerable questions) and reports:

1. **Retrieval hit@k** - was the right document among the retrieved sources?
2. **Answer match** - does the answer contain the expected fact (case-insensitive substring)?
3. **Abstain rate** - for questions not in the docs, did the system say it does not know?

**Baseline with the `mock` provider** (see [eval/results-mock.md](eval/results-mock.md)):

| Metric | Result |
|---|---|
| Retrieval hit@k | 100% (9/9) |
| Answer match | 67% (6/9) |
| Abstains on unanswerable | 100% (3/3) |

How to read this: retrieval and the "don't know" guard work on this set. The three answer misses come from the mock, which just returns the sentence with the most word overlap, not from retrieval. For example, for "How much does the Pro plan cost?" it picks the sentence listing the plan names instead of the one with the price. That is the kind of failure a real model should fix, and it is why the eval measures answers and not just retrieval.

**Results with a real LLM: not run yet** (no API key available when this was written). I will add them to `eval/results-<provider>.md` and update this table rather than quote numbers I have not measured.

Limits of the eval: 12 questions is a smoke test, not a benchmark; substring matching can pass a wrong answer that happens to contain the fact, or fail a correct paraphrase; the questions were written by the same person who wrote the docs.

## Monitoring quality, cost and speed

Each request appends one JSON line to `logs/requests.jsonl` (question, top retrieval score, whether the LLM was called, tokens, estimated cost, latency, error). `GET /stats` aggregates it: request count, LLM calls vs skipped, tokens, cost, p50/p95 latency, errors. API keys and full prompts are never logged.

## Project layout

```
src/        chunker, retriever (BM25), llm (providers), rag (pipeline), metrics, server
docs/       sample Markdown docs (fictional)
eval/       questions.json, run.js, results-*.md
tests/      node:test unit tests
public/     minimal UI
```

## What I would do next

- Retries with backoff and request timeouts per provider; streaming responses.
- Embedding or hybrid retrieval, then compare it to BM25 on the same eval set.
- LLM-as-judge or human-labelled answers for a less crude accuracy metric.
- Larger eval set drawn from real user questions; track the metrics per commit in CI.
