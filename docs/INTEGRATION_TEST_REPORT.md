# Integration test report

| Test layer | Status | Actual evidence |
|---|---|---|
| API unit tests | PASS | 4 suites, 6 tests passed: auth invalid credentials, tenant membership, agent approval safety, cookie-Origin policy. |
| Web unit tests | PASS | 1 suite, 2 tests passed. |
| Playwright | PASS | One login smoke test passed; runner exited cleanly. Authenticated pages were not exercised. |
| Nest API HTTP + database | BLOCKED | Integration test requires PostgreSQL and Redis; no services available. |
| FastAPI/Pytest | BLOCKED | Python/pip unavailable. |
| pgvector retrieval/provider integration | NOT VERIFIED | Code reviewed; no database/provider runtime. |
| Redis/BullMQ job integration | BLOCKED | Redis unavailable. |
| Compose end-to-end | BLOCKED | Docker/Compose unavailable. |

Successful commands in current environment: `npm.cmd run db:generate`, `npm.cmd ls --depth=0`, `npm.cmd run build`, `npm.cmd test`, `npm.cmd run lint`, and `npm.cmd run test:e2e --workspace apps/web`.

After installing dependencies, apply the existing migration and run root `npm.cmd run test:e2e` plus Python `python -m pytest`. Capture the actual output and update blocked rows; do not mark them passed based on code review alone.
