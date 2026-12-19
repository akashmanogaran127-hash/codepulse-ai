from contextlib import asynccontextmanager

from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text

from app.api.v1 import analytics, auth, execution, interviews, problems, reviews
from app.core.cache import cache
from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine, init_db
from app.core.logging import configure_logging, get_logger
from app.core.metrics import metrics_payload
from app.core.middleware import ObservabilityAndSecurityMiddleware
from app.models import Problem
from app.services.seed_data import PROBLEMS
from app.ws.interview_ws import router as ws_router

configure_logging(debug=settings.DEBUG)
logger = get_logger(__name__)


async def seed_problems() -> None:
    async with AsyncSessionLocal() as db:
        for item in PROBLEMS:
            res = await db.execute(select(Problem).where(Problem.id == item["id"]))
            if not res.scalar_one_or_none():
                db.add(Problem(**item))
        await db.commit()
    logger.info("problems_seeded", count=len(PROBLEMS))


@asynccontextmanager
async def lifespan(_app: FastAPI):
    logger.info("startup_begin", app=settings.APP_NAME, env=settings.APP_ENV)
    await init_db()
    await seed_problems()
    await cache.connect()
    logger.info("startup_complete", cache_backend=cache.backend_name)
    yield
    await cache.disconnect()
    await engine.dispose()
    logger.info("shutdown_complete")


app = FastAPI(
    title=f"{settings.APP_NAME} API",
    description=(
        "Production-grade Real-Time AI Interview & Code Review Coach API. "
        "Features WebSocket voice/text streaming, SSE code reviews, sandboxed execution, "
        "JWT rotation, Redis caching/rate-limiting, Celery workers, and Prometheus telemetry."
    ),
    version=settings.APP_VERSION,
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# Middlewares (outermost runs first)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID", "X-Process-Time-Ms", "X-RateLimit-Remaining"],
)
app.add_middleware(ObservabilityAndSecurityMiddleware)


# Health & Observability Probes
@app.get("/health/live", tags=["Health"])
async def liveness():
    return {"status": "alive", "app": settings.APP_NAME, "version": settings.APP_VERSION}


@app.get("/health/ready", tags=["Health"])
async def readiness():
    db_ok = True
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
    redis_ok = await cache.ping()
    return {
        "status": "ready" if db_ok else "degraded",
        "database": "up" if db_ok else "down",
        "cache": cache.backend_name,
        "redis_connected": redis_ok,
    }


@app.get("/metrics", tags=["Observability"], include_in_schema=False)
async def prometheus_metrics():
    payload, content_type = metrics_payload()
    return Response(content=payload, media_type=content_type)


# Versioned REST API Routers
prefix = settings.API_V1_PREFIX
app.include_router(auth.router, prefix=prefix)
app.include_router(problems.router, prefix=prefix)
app.include_router(interviews.router, prefix=prefix)
app.include_router(execution.router, prefix=prefix)
app.include_router(reviews.router, prefix=prefix)
app.include_router(analytics.router, prefix=prefix)

# Real-Time WebSocket Router
app.include_router(ws_router)
