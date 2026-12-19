import time
from uuid import uuid4

import structlog
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.cache import cache
from app.core.config import settings
from app.core.logging import get_logger
from app.core.metrics import HTTP_REQUEST_DURATION_SECONDS, HTTP_REQUESTS_TOTAL

logger = get_logger(__name__)


def _normalize_endpoint(path: str) -> str:
    """Collapse dynamic UUID/int path segments to keep Prometheus label cardinality bounded."""
    parts = path.strip("/").split("/")
    normalized = []
    for part in parts:
        if len(part) >= 20 or part.isdigit():
            normalized.append("{id}")
        else:
            normalized.append(part)
    return "/" + "/".join(normalized) if normalized else "/"


class ObservabilityAndSecurityMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        request_id = request.headers.get("X-Request-ID") or str(uuid4())
        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(request_id=request_id)

        start = time.perf_counter()
        client_ip = request.client.host if request.client else "unknown"

        # Rate limit API endpoints (skip health, metrics, docs, OPTIONS)
        path = request.url.path
        skip_rl = (
            request.method == "OPTIONS"
            or path.startswith("/health")
            or path == "/metrics"
            or path.startswith("/docs")
            or path.startswith("/openapi")
        )
        if not skip_rl and path.startswith(settings.API_V1_PREFIX):
            allowed, remaining = await cache.check_rate_limit(
                f"{client_ip}:{request.method}",
                limit=settings.RATE_LIMIT_REQUESTS_PER_MINUTE,
            )
            if not allowed:
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Rate limit exceeded. Please slow down and retry shortly."},
                    headers={"X-Request-ID": request_id, "X-RateLimit-Remaining": "0"},
                )
        else:
            remaining = settings.RATE_LIMIT_REQUESTS_PER_MINUTE

        try:
            response = await call_next(request)
        except Exception as exc:
            duration = time.perf_counter() - start
            logger.exception("unhandled_request_error", path=path, method=request.method, error=str(exc))
            endpoint = _normalize_endpoint(path)
            HTTP_REQUESTS_TOTAL.labels(method=request.method, endpoint=endpoint, status_code="500").inc()
            HTTP_REQUEST_DURATION_SECONDS.labels(method=request.method, endpoint=endpoint).observe(duration)
            return JSONResponse(
                status_code=500,
                content={"detail": "Internal server error", "request_id": request_id},
                headers={"X-Request-ID": request_id},
            )

        duration = time.perf_counter() - start
        endpoint = _normalize_endpoint(path)
        HTTP_REQUESTS_TOTAL.labels(
            method=request.method,
            endpoint=endpoint,
            status_code=str(response.status_code),
        ).inc()
        HTTP_REQUEST_DURATION_SECONDS.labels(
            method=request.method,
            endpoint=endpoint,
        ).observe(duration)

        # Enterprise security & tracing headers
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Process-Time-Ms"] = f"{duration * 1000:.2f}"
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "microphone=(self), camera=()"

        if path != "/metrics" and not path.startswith("/health"):
            logger.info(
                "http_request",
                method=request.method,
                path=path,
                status_code=response.status_code,
                latency_ms=round(duration * 1000, 2),
                client_ip=client_ip,
            )

        return response
