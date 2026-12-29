# Troubleshooting guide

## Windows prerequisites

1. If WSL 2 is missing, run `wsl --install` and `wsl --update` in an elevated terminal, then restart Windows. Install [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) with the WSL 2 backend and Linux containers; start Docker Desktop and confirm `docker --version` and `docker compose version`.
2. Install Python 3.13 x64 using the [official Windows installer](https://www.python.org/downloads/windows/), select “Add python.exe to PATH,” then confirm `py -3.13 --version` and `py -3.13 -m pip --version`.
3. Node 22 is already supported. In this workspace use `npm.cmd` because PowerShell may block `npm.ps1` under its execution policy.

## Start and inspect the stack

```powershell
Copy-Item .env.example .env
# Edit .env: set independent URL-safe DB password and unique JWT/AI tokens.
docker compose config
docker compose up --build -d postgres redis ai-service
docker compose build api web migrate
docker compose run --rm migrate
docker compose up -d api web
docker compose ps
docker compose logs --tail 100 postgres redis ai-service api web
```

PostgreSQL and Redis host ports bind to loopback. Do not run `docker compose down -v` against a database with data; it deletes named volumes. Normal `docker compose down` preserves them.

## Common symptoms

| Symptom | Checks |
|---|---|
| PowerShell says scripts are disabled for npm | Run `npm.cmd ...`; do not change machine execution policy solely for this project. |
| API rejects config on startup | Replace example JWT and AI tokens; make JWT access and refresh secrets distinct and at least 32 characters. Check `DATABASE_URL` and `REDIS_URL`. |
| PostgreSQL health check stays unhealthy | Check configured POSTGRES_USER/POSTGRES_DB, `docker compose logs postgres`, port conflict on loopback 55432 and disk space. |
| API readiness fails | Verify postgres is healthy and `docker compose run --rm migrate` succeeded. Inspect API logs without posting secret values. |
| AI readiness returns 503 | Check PostgreSQL reachability from AI container, token consistency and migration state. `/health` is liveness; `/health/ready` checks DB. |
| Knowledge indexing fails | Only PDF/TXT/DOCX are accepted, 10 MB limit applies, and files need extractable text. Scanning and hostile-file defenses are not yet provided. |
| Assistant says retrieval preview | Expected with mock development mode. Configure a real provider only after approving privacy/cost policy; otherwise do not label preview output as generated AI. |
| Workflow run remains queued | Inspect Redis/API logs and `WorkflowRun`; worker runtime requires Redis. Current worker records execution only and performs no external side effect. |
| Browser voice unavailable | Speech recognition support and microphone permissions vary. Use text assistant; the voice page is turn-based, not real-time. |
| Playwright cannot start | Build first with `npm.cmd run build`; ensure port 3000 is free; run `npm.cmd run test:e2e --workspace apps/web`. |

## Verification commands

```powershell
npm.cmd run db:generate
npm.cmd run build
npm.cmd test
npm.cmd run lint
npm.cmd run test:e2e --workspace apps/web
```

API integration and Python tests require the services and runtimes above. See `TESTING_REPORT.md` for the current verified boundary.
