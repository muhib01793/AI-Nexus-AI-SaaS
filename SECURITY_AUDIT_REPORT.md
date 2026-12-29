# Security audit report

**Date:** 2026-12-28  
**Assessment:** Code and local test review; no live database/container environment was available.

## Status summary

| Control | Status | Evidence / limit |
|---|---|---|
| Password hashing | NOT VERIFIED | bcrypt cost 12 is present in source; HTTP auth flow not integration-tested. |
| Cookie/session handling | NOT VERIFIED | HttpOnly, SameSite=Strict, production Secure, access expiry and refresh rotation are implemented; live browser/API rotation tests remain unavailable. |
| Origin/CSRF | PASS | Unit tests verify unsafe requests with session cookies require exact configured Origin. No CSRF token is used; reassess if cookie/deployment assumptions change. |
| CORS and security headers | NOT VERIFIED | Exact configured credentialed CORS and Helmet are configured; no running API test. |
| Rate limiting | NOT VERIFIED | Global Nest throttler exists; it is process-local and does not implement per-organization budgets. |
| Tenant isolation | NOT VERIFIED | Membership guard and tenant predicates are present; no complete adversarial integration suite or PostgreSQL RLS. |
| Upload validation | NOT VERIFIED | 10 MB limits and extension allowlist exist. MIME/signature validation, malware scanning and parser resource limits are missing. |
| SQL injection | PASS | Reviewed Prisma bindings and parameterized psycopg vector queries; no dynamic untrusted SQL construction was found in reviewed paths. |
| XSS | NOT VERIFIED | React escapes rendered text by default and Helmet is enabled; no browser security test was run. |
| Secrets | NOT VERIFIED | No `.env` file in workspace. Production config rejects documented placeholder JWT/service secrets; runtime rejection was compiled but not executed. |
| Sensitive logging | NOT VERIFIED | API structured logger records messages/traces; AI logs exception traces. No credential values were observed in inspected logging paths, but production log review was not possible. |
| Dependency advisories | BLOCKED | Fresh npm advisory scan could not reach npm registry. Historical scan had four high Prisma CLI/config findings; no major upgrade was applied. |

## Implemented controls

- Organization context is accepted only after database membership validation.
- Knowledge retrieval filters both chunk and document by the verified organization ID.
- Agent execution uses an allowlisted priority update, validates enum values, requires admin approval, and audits the transactional update.
- PostgreSQL/Redis Compose ports bind to loopback only; AI has no host-published port.
- Production-mode API and AI configuration reject example tokens; access/refresh JWT secrets must be different.

## Priority remediation

1. Add PostgreSQL RLS after designing tenant context/session behavior and prove it with cross-tenant integration tests.
2. Add file signature/type checks, malware scanning and bounded parsing (PDF page count, DOCX expanded size/entry count, processing time).
3. Use a least-privilege runtime database role; the local Compose account is development infrastructure and must not be treated as production credentials.
4. Run the full auth/session/role/tenant API test matrix against real PostgreSQL and Redis.
5. Add distributed rate limits, tenant usage budgets, retention policy and backup/restore drills.
6. Review FastAPI synchronous psycopg calls in async handlers before scaling; profile and move them to async I/O or a bounded thread pool.
7. Refresh npm audit data and review Prisma remediation separately; preserve the current major version until compatibility is tested.
8. Approve provider data processing, residency, redaction and retention policy before enabling real external model calls.

This report is not a penetration test or production security certification. Full findings are in `PHASE_1_3_VERIFICATION_REPORT.md`.
