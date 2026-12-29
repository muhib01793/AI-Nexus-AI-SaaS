# API documentation

OpenAPI UI: `http://localhost:4000/api/v1/docs` after the API starts. API prefix: `/api/v1`. JSON error responses use Nest standard status/message fields. Authenticated requests use cookies; `x-organization-id` selects the current organization and is checked against membership.

| Method | Endpoint | Purpose / access |
|---|---|---|
| GET | `/health` | Liveness |
| GET | `/health/ready` | PostgreSQL readiness |
| POST | `/auth/register` | Create user and organization; returns HttpOnly cookies |
| POST | `/auth/login` | Login and set HttpOnly cookies |
| POST | `/auth/refresh` | Rotate refresh cookie and issue access cookie |
| POST | `/auth/logout` | Revoke refresh token and clear cookies |
| GET | `/me`, `/organizations` | Current user and memberships |
| GET | `/dashboard`, `/analytics` | Actual tenant database counts |
| GET/POST | `/tickets` | List and create tenant support tickets |
| GET | `/leads` | Tenant leads |
| GET/POST | `/knowledge`, `/knowledge/upload` | List and upload/index documents |
| POST/DELETE | `/knowledge/:id/reindex`, `/knowledge/:id` | Re-index or delete an organization document |
| POST | `/assistant/ask` | Ask AI with optional conversation ID |
| GET | `/assistant/conversations` | Tenant conversation history |
| POST | `/agent/tickets/:id/recommend` | Draft with sources and queue priority recommendation |
| GET | `/agent/approvals` | List review items |
| POST | `/agent/approvals/:id/approve` | OWNER/ADMIN approval |
| POST | `/agent/approvals/:id/execute` | Execute allowlisted approved ticket-priority update |
| GET/POST | `/workflows` | List / OWNER or ADMIN create workflow definitions |
| POST | `/workflows/:id/run` | Queue workflow execution in Redis |
| GET | `/ml/benchmark` | Public-data evaluation, not business inference |
| GET | `/admin/team`, `/admin/audit` | OWNER/ADMIN organization records |

The internal FastAPI API is not published by Compose. It requires `x-ai-service-token` and supports health, assistant, upload/index/re-index and ML benchmark routes. Do not expose it directly to the internet. Uploads are limited to 10 MB and PDF/TXT/DOCX. Long responses are ordinary HTTP; token streaming is not implemented.
