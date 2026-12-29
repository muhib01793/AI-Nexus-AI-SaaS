# AI service documentation

## Runtime and boundary

FastAPI is an internal process intended to receive calls from NestJS. Protected assistant, knowledge, and benchmark routes require `x-ai-service-token`. Compose exposes port 8000 only inside its private network. Health routes are `/health` and `/health/ready`.

## Routes

| Route | Purpose |
|---|---|
| `GET /health` | Liveness and configured provider mode. |
| `GET /health/ready` | PostgreSQL connectivity check. |
| `POST /v1/assistant/ask` | JSON answer or SSE stream (`Accept: text/event-stream`), source references and timing metadata. |
| `POST /v1/knowledge/upload` | PDF/TXT/DOCX extraction, indexing and source persistence. |
| `POST /v1/knowledge/index` | Index provided extracted text. |
| `POST /v1/knowledge/{document_id}/reindex` | Rebuild chunks for a tenant-owned document. |
| `GET /v1/ml/benchmark` | Reproducible public-data scikit-learn example, not a business model. |

Nest authenticates the user, checks organization membership, and passes the verified organization ID to the service. Vector retrieval filters both chunk and document organization IDs. Retrieval SQL runs in a worker thread and returns at most three chunks within `RAG_MAX_DISTANCE`.

## Generation and latency

`AI_PROVIDER=gemini` is the default. The Google Gen AI SDK uses the server-only `GEMINI_API_KEY`; the default primary is `gemini-3.5-flash-lite` and fallback is `gemini-3.8-flash`. These can be changed in the root `.env` to supported text generation models. Gemini embeds documents and company-specific queries with `GEMINI_EMBEDDING_MODEL`.

The existing `/assistant/ask` path negotiates JSON or Server-Sent Events. Nest forwards streamed Gemini deltas as they arrive, and saves a turn only after the stream finishes. The browser voice page displays the same deltas then starts speech synthesis when the answer is complete. Browser speech recognition remains turn-based.

General prompts skip vector retrieval. Company-specific prompts and follow-ups to company questions use tenant-isolated RAG. Source excerpts are treated as untrusted prompt input. Answers default to 512 output tokens and use 1024 when a detailed explanation is requested. Context and history are bounded to reduce prompt overhead.

Transient 408/429/5xx, timeout, and network failures retry up to three times per model with exponential backoff, jitter, and `Retry-After` support, but only before the first streamed token. A stream is never restarted after content is emitted. `GEMINI_TIMEOUT_SECONDS` accepts 5–120 seconds per attempt. Permanent credential/configuration errors do not retry, and provider messages are sanitized.

Retrieval-free requests without history or additional context use a short-lived Redis cache scoped by organization and configured model. Cache errors are non-fatal. Set `ASSISTANT_CACHE_TTL_SECONDS=0` to disable it. Logs include retrieval, first-token, and total timings without prompt content.

Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/app/apikey), then put it in `GEMINI_API_KEY` in the root `.env`. Compose passes it only to the server-side AI service. Never add the real value to source control.

## Other providers

- `AI_PROVIDER=mock`, `AI_DEV_MOCK=true`: transparent hashing retrieval preview, not generated answers.
- `AI_PROVIDER=openai`: hosted OpenAI generation and embeddings reduced to 384 dimensions.
- `AI_PROVIDER=transformers`: optional local MiniLM embeddings; generation uses OpenAI if configured, otherwise preview mode.

## Rebuild and local tests

```powershell
docker compose build ai-service api web
docker compose up -d ai-service api web
docker compose ps -a
```

To run Python tests locally, install Python 3.12–3.14, then:

```powershell
cd apps/ai-service
py -3.13 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -e ".[test]"
python -m pytest
```

Re-index existing documents when switching embedding providers so stored vectors match the active provider.

## Limitations

There is no OCR, real-time duplex audio, model registry, or production model monitoring. Indexing and database readiness still use synchronous psycopg. Browser recognition support varies and may use browser-vendor speech services.
