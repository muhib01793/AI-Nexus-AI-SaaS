# Testing and verification report

Date: 2026-12-28. Environment: Windows, Node.js 22.23.5, npm 11.21.3 (`npm.cmd`).

## Passed in this verification run

| Check | Result | Evidence |
|---|---|---|
| Prisma client generation | PASS | `npm.cmd run db:generate` generated Prisma Client 6.19.3 from the current schema. |
| Installed dependency tree | PASS | `npm.cmd ls --depth=0` exited 0; this is not a clean `npm ci` reproduction. |
| API and web production build | PASS | `npm.cmd run build` exited 0; Nest compiled and Next 16.5.2 generated all routes. |
| API unit tests | PASS | `npm.cmd test`: 4 suites, 6 tests passed. Coverage includes invalid credentials, tenant membership guard behavior, cookie Origin policy and support-agent approval/input safety. |
| Web unit tests | PASS | `npm.cmd test`: 1 suite, 2 tests passed for API response handling. |
| Lint | PASS | `npm.cmd run lint` exited 0 for API and web. |
| Browser smoke test and teardown | PASS | `npm.cmd run test:e2e --workspace apps/web` exited 0; 1 Playwright sign-in page test passed and the owned Next.js process stopped. |

## Blocked by environment

| Check | Result | Reason |
|---|---|---|
| Python and pip versions; Pytest | BLOCKED | `python`, `py`, and `pip` are not installed or available on PATH. |
| Docker and Compose validation/startup | BLOCKED | `docker` is not installed or available on PATH. |
| PostgreSQL/pgvector and Redis connectivity | BLOCKED | No local `psql` or `redis-cli`; Docker services could not be started. No live DB/Redis endpoints were configured in the process environment. |
| Prisma migration deployment and API HTTP integration | BLOCKED | Requires live PostgreSQL/pgvector and Redis. The migration SQL was reviewed but not applied. |
| Fresh npm advisory scan | BLOCKED | `npm.cmd audit --omit=dev --json` could not reach the npm advisory endpoint in this environment. |

## Not verified by these tests

- Auth registration/login/refresh/logout end-to-end, cookie behavior, rotation under concurrent use, and role enforcement over HTTP. Unit tests cover only a subset of auth and guard behavior.
- Swagger served over a running API; actual API startup and readiness response against PostgreSQL.
- Cross-tenant integration coverage for every business, document, conversation, agent and workflow endpoint.
- FastAPI startup, token tests, document extraction, pgvector retrieval, conversation persistence, model benchmark, training and deep-learning experiment. Corresponding code and Python tests exist, but were not executed.
- Browser flows beyond unauthenticated access to the login page. Authenticated CRM, assistant, knowledge, voice, workflow and admin paths were not exercised in a browser.
- Compose image builds, migration behavior on PostgreSQL 18, queue processing, cloud deployment, backups/restores, load and recovery behavior.

## Dependency audit history

A previous full audit of this lockfile reported 15 findings (11 moderate and 4 high), with the high findings in the Prisma 6 CLI/config dependency chain. npm proposed a Prisma 8 major update; no forced major update was applied. The current run could not refresh this advisory data because the npm endpoint was unreachable, so the previous counts are historical and need a fresh scan. Resolve the Prisma advisory through a separately reviewed compatibility migration before production.

## Reproduction

```powershell
npm.cmd run db:generate
npm.cmd run build
npm.cmd test
npm.cmd run lint
npm.cmd run test:e2e --workspace apps/web
```

With Docker and Python installed, also run `docker compose config`, start the stack, apply migrations, `npm.cmd run test:e2e` (API plus web), and `python -m pytest` from `apps/ai-service`.
