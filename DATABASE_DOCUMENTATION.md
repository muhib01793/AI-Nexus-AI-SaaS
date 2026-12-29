# Database documentation

PostgreSQL is the system of record. Prisma 6.19 manages relational models and SQL migrations. The initial migration enables pgvector and creates `vector(384)` knowledge embeddings plus an HNSW cosine index. Prisma represents vector values as `Unsupported("vector(384)")`; AI retrieval uses parameterized psycopg SQL because custom vector operations remain outside Prisma's generated API in this stack. The 384 dimensions match the local MiniLM model and a reduced OpenAI embedding response.

## Main entities

- `User`, `Organization`, `Membership`: account, tenant and role membership (`OWNER`, `ADMIN`, `MEMBER`, `AGENT`, `VIEWER`).
- `RefreshToken`: SHA-256 hash of a random opaque refresh token, expiry and revocation.
- `Customer`, `Lead`, `Ticket`: organization-owned CRM and support records.
- `KnowledgeDocument`, `KnowledgeChunk`: extracted text plus tenant-scoped vector chunks.
- `Conversation`, `Message`: organization-owned AI conversation history and source JSON.
- `Workflow`, `WorkflowRun`: tenant-owned definitions and Redis job execution state.
- `AgentApproval`: proposed, approved and executed tool state.
- `AuditEvent`: actor, tenant, action, entity and optional JSON metadata.

Indexes support organization/time, organization/status and vector similarity queries. Deletion cascades from organization to tenant records; deleting a knowledge document cascades to its chunks.

## Migration procedure

Local development: `npm run db:dev`. Deployment: `npm run db:migrate` (`prisma migrate deploy`). Do not use `db push` in production. Back up PostgreSQL before migration. Verify `CREATE EXTENSION vector` is allowed on the selected managed PostgreSQL service.

## Isolation and backup

Application-level queries always bind organization IDs after membership validation. AI vector SQL predicates both chunk and document organization. The schema has tenant IDs but does not yet configure RLS policies; add RLS before production use with sensitive data. The development Compose volume is not a backup. Production backups require encrypted automated snapshots, point-in-time recovery, tested restore drills and a retention policy selected for legal/data-residency needs.
