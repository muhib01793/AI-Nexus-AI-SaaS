# Architecture decisions

## ADR-001: Keep the first release to three application processes

Next handles browser delivery, Nest owns business/auth/tenant boundaries and FastAPI owns Python AI/ML dependencies. PostgreSQL and Redis remain infrastructure. Domain areas share one API process until scaling or ownership evidence justifies another service.

## ADR-002: PostgreSQL is the source of truth

Customer, ticket, workflow, audit, conversation and knowledge records are relational PostgreSQL data. pgvector stores document vectors beside tenant metadata. A separate vector database is unnecessary for the current scale assumptions. Redis is only a queue/cache layer, not the workflow state store.

## ADR-003: Use Prisma for relational records and psycopg SQL for vector operations

Prisma 6.19 provides generated relational types and migration management. The `vector(384)` column is represented as unsupported in Prisma and queried with parameterized psycopg SQL. The dimension is shared by MiniLM and reduced OpenAI embeddings. Prisma 6's CLI/config chain currently has npm high advisories; Prisma 8 is a breaking migration and must be evaluated before production.

## ADR-004: Use same-site HttpOnly cookies

Access and refresh tokens are not returned to browser JavaScript. The access JWT expires after 15 minutes; refresh tokens are random, hashed in storage, rotate on use and are revoked at logout. `SameSite=Strict` and production `Secure` cookies mean web and API should share a site. Origin validation/CSRF tokens remain required if that deployment assumption changes.

## ADR-005: Application membership checks are mandatory tenant gates

The user identity is not sufficient to access tenant data. Nest verifies the selected organization membership on each protected request and binds tenant context only after verification. Queries include organization IDs. Knowledge and workflow relationships use composite tenant-aware foreign keys. RLS is deferred and listed as pre-production work.

## ADR-006: Development AI must be unmistakably non-generative

With no provider key, the default uses lexical hashing retrieval and returns excerpt previews labeled as development. It never fabricates generated answers. OpenAI is the implemented generated provider. Optional Transformers provides local embeddings; no business fine-tuned model is included.

## ADR-007: Model quality needs data, not guessed metrics

The public scikit-learn benchmark is an execution example only. Business predictions stay unavailable without approved labeled data. Synthetic data is limited to the optional MLP experiment, with that limitation recorded alongside its artifact and metrics.

## ADR-008: Agent actions are server-owned and approval-gated

LLMs do not receive database or tool credentials. The support agent can propose a draft and heuristic priority. Only one typed tool can update a ticket's priority, after an organization admin approves it and then explicitly executes it. Both decision and execution are audited.

## ADR-009: Voice remains browser-native and turn-based

Speech recognition and synthesis vary by browser/provider and may process audio outside the app. The UI uses the shared text assistant over HTTP; no claim of live duplex voice or server audio storage is made.

## ADR-010: Workflows are queued, but effects are intentionally absent

BullMQ jobs persist state in PostgreSQL, use retry/backoff and can later host approved automation actions. Current worker only records completion. This avoids presenting an unconfigured external action as real automation.
