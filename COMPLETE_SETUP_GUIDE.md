# Complete setup guide

## Prerequisites

- Docker Desktop / Docker Engine with Compose v2.
- Node.js 22+ and npm for running the web and API outside Docker. Next.js 16 requires a supported modern Node release.
- Python 3.12–3.14 for running the AI service locally; Python 3.13 is the container runtime.
- A PostgreSQL build with pgvector (the supplied Compose image provides it) and Redis 8 (supplied by Compose).
- Chromium for the Playwright browser test: `npx playwright install chromium` (CI installs Chromium with system dependencies).

## First run

1. Copy `.env.example` to `.env`.
2. Set `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` and `AI_SERVICE_TOKEN` to independent random values. Use URL-safe characters in the DB password or percent-encode them in `DATABASE_URL`. Keep `.env` untracked.
3. Start dependencies and AI service: `docker compose up --build -d postgres redis ai-service`.
4. Build the API, web and migration images: `docker compose build api web migrate`.
5. Apply migrations: `docker compose run --rm migrate`.
6. Start the dashboard and API: `docker compose up -d api web`.
7. Browse `http://localhost:3000`, register the first organization owner, and check API liveness at `http://localhost:4000/api/v1/health`.

## Local service development

Keep PostgreSQL and Redis running with `docker compose up -d postgres redis`. Install JavaScript dependencies using `npm.cmd install`, generate Prisma using `npm.cmd run db:generate`, and apply schema using `npm.cmd run db:dev` for local development or `npm.cmd run db:migrate` for deployment. Run API and web in separate shells with `npm.cmd run dev:api` and `npm.cmd run dev:web`.

For Python, create `apps/ai-service/.env` from its example, set `DATABASE_URL` to the local host mapping, then create a virtual environment and install `pip install -e '.[test]'`. Start with `uvicorn ai_nexus.main:app --reload --port 8000` from `apps/ai-service`.

## Configuration

Gemini is the default provider. Create a key in [Google AI Studio](https://aistudio.google.com/app/apikey) and set `GEMINI_API_KEY` in the root `.env`; leave it server-side and do not use a `NEXT_PUBLIC_*` name. Defaults are primary `GEMINI_MODEL=gemini-3.8-flash`, fallback `GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite`, and `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`. Set `GEMINI_TIMEOUT_SECONDS` from 5 to 120 seconds. Compose gives the key only to `ai-service`. Generation retries transient failures up to three times on each model before returning a sanitized error. Rebuild and restart with `docker compose build ai-service api` followed by `docker compose up -d ai-service api web`. Existing knowledge documents embedded by a different provider should be re-indexed from the Knowledge page after switching providers.

`AI_PROVIDER=mock` and `AI_DEV_MOCK=true` is explicit development preview mode and does not generate answers. OpenAI remains available with `AI_PROVIDER=openai` and a valid `OPENAI_API_KEY`. Keep provider keys in a secret store for deployed environments.

`WEB_ORIGIN` must match the browser origin. Browser auth uses HttpOnly, SameSite=Strict cookies, so deploy web and API under the same site and HTTPS. `NEXT_PUBLIC_API_BASE_URL` is compiled into the frontend bundle and must point to the URL the browser can reach.

The Compose API and AI service run with `NODE_ENV=production`. Startup rejects the example JWT and AI service token values; replace them with unique random secrets before starting Compose. The API also rejects identical access and refresh secrets. Local development can use example values only in a local, non-production environment.

Run browser smoke coverage after `npm.cmd run build` with `npm.cmd run test:e2e --workspace apps/web`. The runner owns the Next.js child process and closes it after Playwright exits. The root `npm.cmd run test:e2e` also runs API integration tests, which require the configured PostgreSQL and Redis services and an applied migration.

## Account and organization

The first registration creates a user, organization and OWNER membership in a transaction. There is no default password or seeded account. Role membership is checked by the API on protected routes. Current roles are OWNER, ADMIN, MEMBER, AGENT and VIEWER. Organization selection is sent as `x-organization-id`; the API verifies membership before trusting it.

## Troubleshooting

- API does not boot: check database and Redis health, required JWT secrets, and matching service token.
- Login succeeds but dashboard gets 401: inspect browser cookie settings and ensure web/API are same-site, CORS origin is exact, and credentials are enabled.
- Knowledge upload fails: only text-based PDF, TXT and DOCX are supported; files have a 10 MB limit and must contain extractable text.
- AI unavailable: check `GET /health` on the AI service, the shared token, database readiness, and provider settings. Missing provider credentials return service errors instead of fake answers.
- Workflow run stays queued: check Redis and API logs, and inspect `WorkflowRun` state in PostgreSQL.
- Browser voice unavailable: permission and Web Speech recognition support vary by browser. Use the text assistant as a fallback.
