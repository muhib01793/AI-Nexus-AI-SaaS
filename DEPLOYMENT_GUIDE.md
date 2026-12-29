# Deployment guide

## Local Compose

Use the commands in README. Migrations are an explicit one-off command before starting the API. Compose exposes web and API on host ports; PostgreSQL and Redis bind only to `127.0.0.1` for local development, and the AI service is internal-only. Default DB credentials and provider mode are development-only.

## Production target

- Build and scan immutable API, web and AI service images; push to ECR.
- Run ECS/Fargate tasks in private subnets behind an ALB. Terminate TLS with ACM and route web/API through one site when possible for strict cookies.
- Use RDS PostgreSQL with pgvector extension and automated encrypted backups/PITR; ElastiCache Redis with authentication, TLS and persistence/HA settings appropriate to job durability.
- Keep tasks private, allow API-to-AI and API-to-data paths only, and manage secrets in AWS Secrets Manager with IAM task roles.
- Run a migration task from the same release image before API rollout. Use backward-compatible migrations and a rollback plan.
- Export structured logs/metrics/traces to CloudWatch or an approved observability platform. Add alarms for error rate, latency, queue age, DB capacity, provider failures and cost.

## GitHub Actions outline

The repository includes `.github/workflows/ci.yml` for Node/Python setup, npm lockfile installation, Prisma generation/migration, builds, unit/integration tests, lint, Python tests and Playwright. It does not deploy. A future deployment workflow should use OIDC to assume a least-privilege AWS role, publish immutable image digests, migrate, deploy and check health after account, region, role and deployment approval are established.

No cloud service was provisioned. Confirm budget, region, data residency, domain, availability target and AWS account access before deployment.
