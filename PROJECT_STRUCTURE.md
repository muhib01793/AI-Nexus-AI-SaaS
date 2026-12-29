# Project structure

```text
AI_Nexus/
├── .github/workflows/ci.yml       CI build, lint, unit, integration and browser checks
├── apps/
│   ├── api/                       NestJS business API
│   │   ├── prisma/schema.prisma   Relational schema and vector column declaration
│   │   ├── prisma/migrations/     Versioned PostgreSQL schema changes
│   │   ├── src/auth/              Cookie sessions, password hashing, JWT and tenant guards
│   │   ├── src/api/               Tenant business, AI proxy and BullMQ worker
│   │   ├── src/prisma/            Prisma client lifecycle
│   │   └── test/                  Jest unit and PostgreSQL/Redis integration tests
│   ├── web/                       Next.js App Router dashboard
│   │   ├── src/app/(workspace)/   Protected CRM, support, AI, knowledge, analytics, voice, workflow and admin pages
│   │   ├── src/app/login/         Sign-in
│   │   ├── src/app/register/      Account and organization registration
│   │   ├── src/lib/api.ts         Cookie-aware HTTP client and refresh handling
│   │   └── e2e/                   Playwright browser smoke tests
│   └── ai-service/                FastAPI intelligence service
│       ├── src/ai_nexus/          Provider, RAG, API, security and ML modules
│       ├── tests/                 Pytest retrieval, provider and API guard checks
│       └── scripts/               Optional synthetic-data PyTorch experiment
├── docker-compose.yml            Local PostgreSQL/pgvector, Redis and service topology
├── package.json                  npm workspaces and shared commands
├── package-lock.json             Resolved JavaScript dependency graph
├── .env.example                  Local variable template; no production secrets
├── README.md                     Quick start and scope
├── COMPLETE_SETUP_GUIDE.md       Detailed local setup and troubleshooting
├── SYSTEM_ARCHITECTURE.md        Runtime boundaries and data flow
├── API_DOCUMENTATION.md          API inventory and auth boundary
├── DATABASE_DOCUMENTATION.md     Entities, migration and isolation approach
├── AI_ML_DOCUMENTATION.md        Provider, RAG and model limitations
├── AGENTIC_AI_DOCUMENTATION.md   Agent tools and approval safety
├── VOICE_AI_DOCUMENTATION.md     Browser voice capabilities/limits
├── SECURITY_GUIDE.md             Controls and production gaps
├── DEPLOYMENT_GUIDE.md           Compose and AWS target architecture
└── TESTING_REPORT.md             Executed checks and blocked checks
```

Domain controllers currently live in one Nest API module to keep the initial service boundary small. As teams and APIs grow, split support, CRM, knowledge, workflows and administration into separate Nest modules without splitting them into deployed microservices.
