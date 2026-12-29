# Docker verification

| Check | Status | Evidence |
|---|---|---|
| Docker Desktop/Engine | BLOCKED | `docker` not found. |
| Compose v2 | BLOCKED | `docker compose` unavailable. |
| WSL status | BLOCKED | `wsl --status` returned `Wsl/E_ACCESSDENIED`; no permission bypass attempted. |
| winget | BLOCKED | `winget` not found. |
| Compose source review | PASS | Six services are declared: PostgreSQL, Redis, AI, API, migrate, web. DB/cache host ports bind to loopback; volumes, health checks, dependency conditions and restart policies are configured for long-running services. |
| Compose parse | PASS | `docker compose config --quiet` exited 0 with the git-ignored local environment. |
| PostgreSQL/Redis startup | FAIL | Redis started and passed `PONG`. PostgreSQL initially restarted because the PostgreSQL 18 image requires the volume at `/var/lib/postgresql`, while Compose mounted `/var/lib/postgresql/data`; the mount is corrected but must be retested. |

Port inspection found an existing listener on `0.0.0.0:5432` (PID 4500). It was left untouched; the project maps its database to loopback host port 55432 and container port 5432.

Registry read on this environment reported Windows Pro, DisplayVersion 24H2, build 26100. Install Docker Desktop using [Docker’s official Windows guide](https://docs.docker.com/desktop/setup/install/windows-install/), choose WSL 2/Linux containers if available, start Docker Desktop, and verify:

```powershell
docker --version
docker compose version
docker compose config
```

No `down -v`, volume deletion, database reset, or public DB/cache port binding was used.
