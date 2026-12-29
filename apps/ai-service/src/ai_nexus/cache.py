import hashlib
import logging
from functools import lru_cache

from redis.asyncio import Redis

from .config import settings

log = logging.getLogger("ai_nexus.cache")


@lru_cache(maxsize=1)
def redis_client() -> Redis:
    return Redis.from_url(settings.redis_url, decode_responses=True, socket_connect_timeout=0.2, socket_timeout=0.2)


def cache_key(organization_id: str, model: str, question: str) -> str:
    digest = hashlib.sha256(f"{organization_id}\0{model}\0{question.strip()}".encode()).hexdigest()
    return f"ai-nexus:assistant:general:v1:{digest}"


async def get_general_answer(organization_id: str, model: str, question: str) -> str | None:
    if settings.assistant_cache_ttl_seconds <= 0:
        return None
    try:
        return await redis_client().get(cache_key(organization_id, model, question))
    except Exception as exc:
        log.debug("assistant cache read skipped (%s)", type(exc).__name__)
        return None


async def set_general_answer(organization_id: str, model: str, question: str, answer: str) -> None:
    if settings.assistant_cache_ttl_seconds <= 0:
        return
    try:
        await redis_client().set(cache_key(organization_id, model, question), answer, ex=settings.assistant_cache_ttl_seconds)
    except Exception as exc:
        log.debug("assistant cache write skipped (%s)", type(exc).__name__)
