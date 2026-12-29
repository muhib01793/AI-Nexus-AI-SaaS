# Database verification

| Check | Status | Evidence |
|---|---|---|
| Prisma schema/client generation | PASS | Prisma Client 6.19.3 generated successfully. |
| Migration inventory | PASS | One initial migration directory: `202612280001_init`. |
| Migration applied to PostgreSQL | BLOCKED | Docker/PostgreSQL are unavailable; no database reset or migration deployment was attempted. |
| pgvector extension/version | NOT VERIFIED | Migration declares `CREATE EXTENSION IF NOT EXISTS vector` and `vector(384)` plus HNSW cosine index, but no live DB inspection occurred. |
| Data/tenant relationships | NOT VERIFIED | Schema review found tenant IDs and composite organization/document and organization/workflow relations; live FK/constraint behavior and complete tenant isolation were not tested. |
| PostgreSQL connectivity and CRUD | BLOCKED | No DB endpoint, `psql`, or Docker service available. |

## Safe execution after environment setup

Start the Compose PostgreSQL service and wait for its health check, inspect existing data first, then run `docker compose run --rm migrate`. Verify with `npm.cmd run db:migrate` or Prisma migrate status using the configured connection. Do not run `migrate reset`, remove volumes, or use `docker compose down -v`.

Database documentation is in the root `DATABASE_DOCUMENTATION.md`.
