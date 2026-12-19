import json
import time
from typing import Any

import redis.asyncio as aioredis

from app.core.config import settings
from app.core.logging import get_logger
from app.core.metrics import CACHE_OPERATIONS_TOTAL

logger = get_logger(__name__)


class CacheService:
    """Async Redis cache with transparent in-memory TTL fallback for local dev."""

    def __init__(self) -> None:
        self._redis: aioredis.Redis | None = None
        self._memory: dict[str, tuple[float, str]] = {}
        self._rate_memory: dict[str, list[float]] = {}
        self.backend_name: str = "memory"

    async def connect(self) -> None:
        if not settings.REDIS_ENABLED:
            self.backend_name = "memory"
            logger.info("cache_initialized", backend="memory", reason="redis_disabled")
            return
        try:
            client = aioredis.from_url(
                settings.REDIS_URL,
                encoding="utf-8",
                decode_responses=True,
                socket_connect_timeout=1.5,
                socket_timeout=1.5,
            )
            await client.ping()
            self._redis = client
            self.backend_name = "redis"
            logger.info("cache_initialized", backend="redis", url=settings.REDIS_URL)
        except Exception as exc:
            self._redis = None
            self.backend_name = "memory"
            logger.warning(
                "redis_unavailable_fallback_memory",
                error=str(exc),
                hint="Start Redis or run via docker-compose for distributed caching.",
            )

    async def disconnect(self) -> None:
        if self._redis is not None:
            await self._redis.aclose()
            self._redis = None

    async def ping(self) -> bool:
        if self._redis is None:
            return False
        try:
            return bool(await self._redis.ping())
        except Exception:
            return False

    async def get_json(self, key: str) -> Any | None:
        if self._redis is not None:
            try:
                raw = await self._redis.get(key)
                if raw is None:
                    CACHE_OPERATIONS_TOTAL.labels(backend="redis", result="miss").inc()
                    return None
                CACHE_OPERATIONS_TOTAL.labels(backend="redis", result="hit").inc()
                return json.loads(raw)
            except Exception:
                pass

        entry = self._memory.get(key)
        if not entry:
            CACHE_OPERATIONS_TOTAL.labels(backend="memory", result="miss").inc()
            return None
        expires_at, raw = entry
        if expires_at < time.time():
            self._memory.pop(key, None)
            CACHE_OPERATIONS_TOTAL.labels(backend="memory", result="miss").inc()
            return None
        CACHE_OPERATIONS_TOTAL.labels(backend="memory", result="hit").inc()
        return json.loads(raw)

    async def set_json(self, key: str, value: Any, ttl_seconds: int = 300) -> None:
        raw = json.dumps(value, default=str)
        if self._redis is not None:
            try:
                await self._redis.setex(key, ttl_seconds, raw)
                return
            except Exception:
                pass
        self._memory[key] = (time.time() + ttl_seconds, raw)

    async def delete(self, key: str) -> None:
        if self._redis is not None:
            try:
                await self._redis.delete(key)
            except Exception:
                pass
        self._memory.pop(key, None)

    async def check_rate_limit(
        self,
        identifier: str,
        limit: int = settings.RATE_LIMIT_REQUESTS_PER_MINUTE,
        window_seconds: int = 60,
    ) -> tuple[bool, int]:
        """Sliding window rate limiter. Returns (allowed, remaining)."""
        now = time.time()
        key = f"rl:{identifier}"

        if self._redis is not None:
            try:
                pipe = self._redis.pipeline()
                pipe.zremrangebyscore(key, 0, now - window_seconds)
                pipe.zadd(key, {f"{now}": now})
                pipe.zcard(key)
                pipe.expire(key, window_seconds)
                results = await pipe.execute()
                count = int(results[2])
                allowed = count <= limit
                return allowed, max(0, limit - count)
            except Exception:
                pass

        bucket = [ts for ts in self._rate_memory.get(key, []) if ts > now - window_seconds]
        bucket.append(now)
        self._rate_memory[key] = bucket
        count = len(bucket)
        return count <= limit, max(0, limit - count)


cache = CacheService()
