# AI Nexus project report

## Delivered baseline

The repository is a Git-initialized npm monorepo with a Next.js dashboard, NestJS business API, FastAPI intelligence service, PostgreSQL/pgvector schema and migration, Redis/BullMQ workflow queue, Compose configuration, GitHub Actions CI, tests and project documentation.

Implemented paths include registration/login with password hashing and cookie sessions, refresh rotation, organization membership checks, tenant-scoped leads/customers/tickets, document extraction/chunking/embedding/retrieval, assistant conversation persistence, data-backed summary analytics, a non-business public-data ML benchmark, an optional synthetic-data PyTorch experiment, browser-native turn-based voice, support draft/approval flow and workflow execution records. These features have different verification coverage; see `PHASE_1_3_VERIFICATION_REPORT.md`.

## Architecture

The browser calls NestJS. Nest authenticates, verifies organization membership, applies RBAC and owns business records and audit events. FastAPI is intended to stay private behind a shared service token and owns provider calls, embeddings, extraction and retrieval. PostgreSQL is the system of record and stores 384-dimensional pgvector embeddings. Redis backs workflow job delivery. A single constrained support tool can update a tenant-scoped ticket priority after administrator approval.

## Technology

- Next.js 16.5.2, React 19.3, TypeScript 5.9 and Tailwind 3.4
- Node.js 22, NestJS 11 and Prisma 6.19
- Python 3.13 container, FastAPI, scikit-learn; optional PyTorch and Transformers
- PostgreSQL 18 with pgvector and Redis 8 with BullMQ 6.9
- Docker Compose and GitHub Actions CI

See `TECHNOLOGY_SELECTION.md` for version rationale and source links.

## Verified results

- Prisma client generation, Nest/Next production build and lint passed.
- API unit tests: 6 passed across 4 suites. Web unit tests: 2 passed.
- Browser sign-in smoke test: 1 passed; the revised runner exited cleanly.
- Python tests, live migration, DB/Redis integration and Docker Compose remain unverified because Python and Docker are unavailable.
- A fresh npm advisory scan could not reach the npm endpoint. A prior scan reported four high Prisma 6 CLI/config advisories, which remain to be reviewed.

## Limits and production status

This project is not production-ready. There are no business lead/churn/support models or business accuracy claims. The public dataset benchmark is unrelated to business predictions; the optional neural experiment uses synthetic data. Streaming responses, invitations/SSO/MFA, per-organization provider configuration and usage enforcement, complete automation actions, real-time voice, malware scanning, OCR, PostgreSQL RLS, retention automation, production monitoring and backup drills remain outstanding. Runtime behavior against PostgreSQL, Redis and Python has not yet been demonstrated.

## Next actions

1. Install Docker Desktop with Compose v2 and Python 3.13; run Compose validation/startup, migrations, API integration tests and Pytest.
2. Run a fresh npm dependency audit when the registry endpoint is reachable; assess the Prisma 8 major migration separately and rerun compatibility checks if selected.
3. Add upload scanning and parser resource limits, RLS/adversarial tenant tests, retention controls, usage limits and backup/restore drills. The API now checks Origin for cookie-authenticated mutations.
4. Expand browser and API integration tests to cover authenticated workflows and all tenant-sensitive paths.
5. Agree provider/data policy, datasets and AWS budget/region before any deployment. No cloud resources were provisioned.
