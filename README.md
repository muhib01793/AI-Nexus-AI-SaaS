# AI Nexus

AI Nexus is a multi-tenant business automation platform starter for customer operations, support, organization knowledge, responsible AI assistance, workflows and analytics. The workspace began empty, so this repository establishes the initial product baseline rather than extending an existing application.

## What is implemented

- Next.js 16.5.2 + React 19.3 + TypeScript dashboard with responsive navigation, authentication, CRM lead view, support tickets, knowledge, assistant, ML benchmark, agent review, voice and workflow pages.
- NestJS 11 API with validated configuration, OpenAPI, rate limiting, secure cookies, JWT access tokens, rotating refresh tokens, bcrypt password hashing, membership-based RBAC and tenant-scoped queries.
- PostgreSQL schema and migrations for users, organizations, memberships, CRM, tickets, knowledge chunks (`pgvector`), user-scoped conversations, persistent user memories (`UserMemory`), workflows, approvals and audit events.
- Persistent user identity & ChatGPT-style long-term memory (`PATCH /me`, `/memories` CRUD) scoped by authenticated `userId` and `organizationId`, with automatic secret/credential filtering and personalization in both text and voice sessions.
- Persistent conversation history with New Chat, rename (`PATCH /assistant/conversations/:id`), delete (`DELETE /assistant/conversations/:id`), and search (`GET /assistant/conversations?q=...`).
- Real-time Voice assistant powered by Google Gemini Live Interactions API over browser WebRTC (`gemini-live-1`) using short-lived interaction-scoped tokens, barge-in interruption, mute/pause/resume, device selection, and tenant-scoped RAG tool calls.
- FastAPI AI service with a Google Gemini provider, PDF/TXT/DOCX extraction, Gemini embeddings, conversational generation and organization-filtered pgvector retrieval. OpenAI and clearly labeled development preview providers remain available.
- A constrained support agent flow: draft and rule-based priority recommendation, approval by an organization administrator, then explicit execution of the ticket-priority update with an audit event.
- Redis/BullMQ workflow execution records with retry policy. The current workflow worker records runs; it does not perform external actions.
- Real database-backed dashboard and analytics, plus a clearly labeled public-data ML benchmark and reusable supervised baseline trainer.

## Architecture and setup

See [COMPLETE_SETUP_GUIDE.md](COMPLETE_SETUP_GUIDE.md), [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md), [DATABASE_DOCUMENTATION.md](DATABASE_DOCUMENTATION.md), and [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

### Quick start with Docker

Prerequisites: Docker Desktop with Compose, Git, and Node.js 22.22.3 or newer for local tooling. Use production-grade secrets for any shared environment.

```powershell
Copy-Item .env.example .env
```

Edit `.env` and replace the database password, both JWT secrets and `AI_SERVICE_TOKEN` with independent random values. Use URL-safe characters in the database password or percent-encode reserved characters in the connection URL. Then:

```powershell
docker compose up --build -d postgres redis ai-service
docker compose build api web migrate
docker compose run --rm migrate
docker compose up -d api web
```

Open `http://localhost:3000`, create the first account and organization, and inspect OpenAPI at `http://localhost:4000/api/v1/docs`.

Gemini is the default provider. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/app/apikey), put it in the server-only `GEMINI_API_KEY` value in `.env`, and keep `AI_PROVIDER=gemini`. The default generation model is `gemini-3.8-flash`, with `gemini-3.5-flash-lite` as a fallback after transient primary failures; embeddings use `gemini-embedding-001`. Change `GEMINI_FALLBACK_MODEL` to select another supported text model. Requests retry transient provider errors up to three times per model. `GEMINI_TIMEOUT_SECONDS` controls each model request from 5 to 120 seconds. Do not place the key in any `NEXT_PUBLIC_*` variable. To apply the settings in Docker, run `docker compose build ai-service api`, then `docker compose up -d ai-service api web`. The first Gemini index/query may take longer while documents are embedded; re-index documents that were previously embedded with another provider. Gemini usage may incur charges.

The Voice assistant uses Google's Live Interactions API over browser WebRTC with the stable `gemini-live-1` model. The AI service creates non-stored interactions and returns only a short-lived, interaction-scoped credential to the authenticated web client. NestJS checks organization membership before session creation, company-knowledge search, and transcript persistence. The Gemini API key remains in the AI service. Microphone use requires HTTPS or localhost and browser permission. Set `GEMINI_LIVE_MODEL` only when changing to another Live Interactions model supported by your Google account. Rebuild with `docker compose build ai-service api web` and restart with `docker compose up -d ai-service api web` after changing source or model configuration. Google currently labels the Live Interactions API and SDK helper schemas as `v1beta`; review [Live Interactions](https://aistudio.google.com/docs/live-api/live-interactions) and [interaction-scoped tokens](https://aistudio.google.com/docs/live-api/ephemeral-tokens) before changing the integration.

OpenAI remains available by setting `AI_PROVIDER=openai` and `OPENAI_API_KEY`. The local `mock` provider is a development retrieval preview only and does not generate answers.

### Local test and build commands

```powershell
npm.cmd install
npm.cmd run db:generate
npm.cmd run build
npm.cmd test
npm.cmd run lint
npm.cmd run test:e2e --workspace apps/web
```

The browser test command starts and stops the built Next.js server with a small Node runner so process cleanup is reliable on Windows. API e2e tests require PostgreSQL and Redis and are included in the root `npm.cmd run test:e2e` command.

Python AI service setup and tests:

```powershell
cd apps/ai-service
py -3.13 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -e ".[test]"
python -m pytest
```

The optional PyTorch experiment uses `python -m pip install -e ".[deep-learning]"` and `python scripts/train_mlp_experiment.py`. It trains on synthetic development data and saves artifacts locally.

## Important limits

This is a working baseline, not a production-ready SaaS claim. Business ML models require labeled organization data and have not been trained. The public dataset benchmark is unrelated to business predictions. Gemini and OpenAI hosted providers make external model calls and may incur charges. Workflow execution currently records successful queue processing without carrying out an external business operation. Voice support depends on browser speech recognition and synthesis APIs. Organization invitations, billing, data retention automation, malware scanning, streaming tokens, production observability, backups and cloud deployment still need deliberate implementation and operational review.

## Project structure

```text
apps/
  api/          NestJS API, Prisma schema/migrations, tests, Dockerfile
  web/          Next.js dashboard, browser tests and runner, Dockerfile
  ai-service/   FastAPI, provider/RAG/ML code, tests and experiment
docker-compose.yml
*.md            Setup, design, security and verification records
```

Additional project records are in the root documentation files listed above and in [FINAL_PROJECT_REPORT.md](FINAL_PROJECT_REPORT.md).
