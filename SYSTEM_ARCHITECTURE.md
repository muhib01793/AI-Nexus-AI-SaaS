# System architecture

## Runtime boundaries

```mermaid
flowchart LR
  B[Browser: Next.js / React] -->|HTTPS, HttpOnly cookie| A[NestJS API]
  A -->|Prisma, tenant-scoped query| P[(PostgreSQL + pgvector)]
  A -->|BullMQ| R[(Redis)]
  R --> A
  A -->|private shared-token HTTP| I[FastAPI AI service]
  I -->|organization-filtered SQL/vector search| P
  I -->|provider abstraction| L[Gemini API default; OpenAI optional]
```

The monorepo uses three deployable processes, not a collection of domain microservices. NestJS is the authentication, tenant and business API boundary. FastAPI owns AI provider access, document extraction/indexing and ML utilities. PostgreSQL owns business records and vectors. Redis backs workflow job delivery.

## Request boundaries

1. The browser sends same-site HttpOnly cookies and an organization ID header.
2. Nest verifies the access JWT, then checks a database membership for the requested organization on each protected request.
3. Controllers scope every tenant data query to the verified organization ID. RBAC checks gate administrative operations.
4. Nest calls the private AI service with an internal service token and the already verified organization ID. AI reads and writes with organization predicates. The AI container has no host-published port in Compose.
5. Human-approved support actions execute through an allowlisted API operation and write an audit record.

## Frontend

Next App Router contains public login/registration and a client-side protected workspace shell. The shell loads `/me`; private route authorization is enforced by the API rather than relying on client routing. A small fetch client sends credentials, handles one refresh attempt, adds the selected organization, and surfaces API errors. Pages render explicit loading, empty and error states.

## Backend

Nest modules are divided into auth, Prisma infrastructure, health and business API. DTO validation rejects unknown properties. Helmet, CORS, throttling and standard Nest exception responses are enabled. Prisma migrations define database structure; application code owns tenant membership/RBAC checks.

## AI, retrieval and agent

PDF/TXT/DOCX uploads pass through Nest auth, then to FastAPI. The AI service extracts text, stores the document, chunks it and creates 384-dimensional embeddings. Gemini uses `gemini-embedding-001` reduced to 384 dimensions; OpenAI mode requests reduced 384-dimensional embeddings, development uses a 384-bucket hashing vectorizer, and optional MiniLM also produces 384 dimensions. This matches PostgreSQL `vector(384)`. Retrieval filters both chunk and document by organization before cosine ranking. Gemini gets retrieved text as untrusted context and can answer general questions when no organization documents match. A separate server-controlled agent flow creates a draft and priority suggestion. Only the allowlisted ticket-priority tool can execute, and only after an administrator approves it.

## Data and tenant isolation

Tenant-owned business tables carry `organizationId` and indexes commonly begin with tenant ID. `TenantGuard` verifies membership. Conversations are tenant-scoped and messages are reached only through a conversation owned by that tenant. Refresh tokens are random, hashed at rest and rotated. The AI service filters knowledge rows by organization. Production hardening should add PostgreSQL row-level security and explicit adversarial isolation tests before handling sensitive customer data.

## Deployment

Compose runs PostgreSQL/pgvector, Redis, FastAPI, NestJS and Next.js. API/AI are separate processes because their runtimes and model dependencies differ. In AWS, a reasonable first deployment is ECS/Fargate services behind an ALB, RDS PostgreSQL with pgvector support, ElastiCache Redis, ECR images, Secrets Manager and CloudWatch. This is a documented target, not a deployed environment. Choose region, data residency, availability, scaling and cost targets before provisioning.
