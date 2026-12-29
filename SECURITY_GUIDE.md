# Security guide

## Implemented controls

- bcrypt cost 12 password hashes; no secret values in source control.
- 15-minute JWT access cookie is HttpOnly, SameSite=Strict, Secure in production; rotating opaque refresh tokens are random, stored hashed, expiry-bound and revocable.
- Authentication guard and per-request organization membership guard. Tenant ID comes from a verified membership; protected records are filtered by tenant.
- OWNER/ADMIN checks for approvals, workflow creation and admin records; AGENT/ADMIN/OWNER can index knowledge; document deletion is admin-only.
- DTO validation, Helmet, explicit credentialed CORS origin, global request throttling, parameterized SQL for vector operations, upload size/type checks, AI internal shared token.
- Production API/AI startup rejects the example service token; the API also rejects the example JWT values and matching access/refresh secrets.
- LLM cannot authorize tools. Server allowlists and validates the approved support priority tool; action and audit state update transactionally.

## Required before production

1. Configure HTTPS, same-site deployment, managed secrets, secret rotation, and a real Redis/PostgreSQL network policy.
2. Add PostgreSQL RLS and adversarial cross-tenant tests, plus a security review of every new query and async job.
3. Keep the exact Origin check on state-changing cookie-authenticated requests. Add CSRF tokens if cookie deployment or SameSite policy changes make cross-site requests possible; bearer-only API requests do not use browser cookies.
4. Add upload malware scanning, decompression/page/parse resource limits, retention/deletion policies, provider data-processing review and PII redaction.
5. Add rate/usage limits by account and organization, audit retention/immutability controls, dependency scanning and container/image patch automation.
6. Configure encrypted backups, restore drills, alerting, incident response and data-residency policy.

The shared AI service token has a local default in examples, but the Compose production-mode service rejects that value at startup. Do not expose the AI service to public ingress. Never commit `.env` or model/data artifacts containing customer information.
