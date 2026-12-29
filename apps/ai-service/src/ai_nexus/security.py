import hmac
from fastapi import Header, HTTPException
from .config import settings

async def require_service_token(x_ai_service_token: str | None = Header(default=None)) -> None:
    """Shared-secret boundary for private API-to-AI calls; public traffic enters through Nest."""
    if not x_ai_service_token or not hmac.compare_digest(x_ai_service_token, settings.ai_service_token):
        raise HTTPException(status_code=401, detail="Unauthorized service request")
