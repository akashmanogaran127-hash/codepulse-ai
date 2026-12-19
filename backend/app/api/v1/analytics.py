from collections import defaultdict

from fastapi import APIRouter, Depends
from prometheus_client import REGISTRY
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.core.cache import cache
from app.core.config import settings
from app.core.database import engine, get_db
from app.models import CodeReviewRecord, InterviewSession, User
from app.schemas.schemas import CodeReviewOut, DashboardAnalytics, InterviewSummaryOut
from app.services.ai_engine import resolve_provider

router = APIRouter(tags=["Analytics & System Ops"])


@router.get("/analytics/dashboard", response_model=DashboardAnalytics)
async def get_dashboard(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sess_res = await db.execute(
        select(InterviewSession)
        .where(InterviewSession.user_id == user.id)
        .options(selectinload(InterviewSession.problem))
        .order_by(InterviewSession.started_at.desc())
    )
    sessions = sess_res.scalars().all()

    rev_res = await db.execute(
        select(CodeReviewRecord)
        .where(CodeReviewRecord.user_id == user.id)
        .order_by(CodeReviewRecord.created_at.desc())
    )
    reviews = rev_res.scalars().all()

    completed = [s for s in sessions if s.status == "completed" and s.overall_score is not None]
    avg_interview_score = (
        round(sum(s.overall_score for s in completed if s.overall_score is not None) / len(completed), 1)
        if completed
        else 0.0
    )
    avg_review_score = (
        round(sum(r.quality_score for r in reviews) / len(reviews), 1) if reviews else 0.0
    )

    total_passed = sum(s.tests_passed for s in sessions)
    total_tests = sum(s.tests_total for s in sessions)
    pass_rate = round((total_passed / total_tests) * 100, 1) if total_tests > 0 else 0.0

    # Radar aggregation (strictly from real user sessions — 0 if no sessions yet)
    dims = ["clarity", "correctness", "optimization", "edge_cases", "communication"]
    radar = []
    for dim in dims:
        vals = [float((s.rubric_scores or {}).get(dim, 0)) for s in sessions]
        avg_v = round(sum(vals) / len(vals), 1) if vals else 0.0
        radar.append(
            {
                "skill": dim.replace("_", " ").title(),
                "score": avg_v,
                "benchmark": 80,
            }
        )

    # Trend chart (chronological)
    trend = []
    for s in reversed(completed[-10:]):
        label = s.started_at.strftime("%b %d") if s.started_at else "Session"
        trend.append(
            {
                "date": label,
                "score": round(float(s.overall_score or 0), 1),
                "title": s.problem.title if s.problem else s.problem_id,
            }
        )

    # Track breakdown
    track_counts: dict[str, int] = defaultdict(int)
    for s in sessions:
        track_name = s.problem.track if s.problem else "General"
        track_counts[track_name] += 1
    track_breakdown = [{"track": k, "sessions": v} for k, v in track_counts.items()]

    recent_summaries = []
    for s in sessions[:6]:
        out = InterviewSummaryOut.model_validate(s)
        if s.problem:
            out.problem_title = s.problem.title
            out.problem_difficulty = s.problem.difficulty
            out.problem_track = s.problem.track
        recent_summaries.append(out)

    # Weighted readiness computed strictly from real data available
    weight_sum = 0.0
    score_sum = 0.0
    if completed:
        score_sum += avg_interview_score * 0.65
        weight_sum += 0.65
    if reviews:
        score_sum += avg_review_score * 0.20
        weight_sum += 0.20
    if total_tests > 0:
        score_sum += pass_rate * 0.15
        weight_sum += 0.15
    readiness = round(score_sum / weight_sum, 1) if weight_sum > 0 else 0.0

    return DashboardAnalytics(
        readiness_score=min(99.0, readiness),
        total_interviews=len(sessions),
        completed_interviews=len(completed),
        total_reviews=len(reviews),
        avg_review_score=avg_review_score,
        tests_pass_rate=pass_rate,
        xp_points=user.xp_points,
        streak_days=user.streak_days,
        radar_metrics=radar,
        score_trend=trend,
        track_breakdown=track_breakdown,
        recent_sessions=recent_summaries,
        recent_reviews=[CodeReviewOut.model_validate(r) for r in reviews[:5]],
    )


@router.get("/system/status")
async def system_status():
    """Live telemetry snapshot for the Architecture & Observability panel."""
    db_ok = True
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
    except Exception:
        db_ok = False

    redis_ok = await cache.ping()
    provider, _ = resolve_provider()

    # Collect key Prometheus counters cleanly from the in-process registry
    counters: dict[str, float] = {
        "http_requests_total": 0.0,
        "active_ws_connections": 0.0,
        "ai_stream_tokens_total": 0.0,
        "code_executions_total": 0.0,
        "code_reviews_total": 0.0,
        "interview_sessions_total": 0.0,
        "cache_hits": 0.0,
        "cache_misses": 0.0,
    }
    for metric in REGISTRY.collect():
        for sample in metric.samples:
            if sample.name == "codepulse_http_requests_total":
                counters["http_requests_total"] += sample.value
            elif sample.name == "codepulse_active_websocket_connections":
                counters["active_ws_connections"] = sample.value
            elif sample.name == "codepulse_ai_stream_tokens_total":
                counters["ai_stream_tokens_total"] += sample.value
            elif sample.name == "codepulse_code_executions_total":
                counters["code_executions_total"] += sample.value
            elif sample.name == "codepulse_code_reviews_total":
                counters["code_reviews_total"] += sample.value
            elif sample.name == "codepulse_interview_sessions_total":
                counters["interview_sessions_total"] += sample.value
            elif sample.name == "codepulse_cache_operations_total":
                if sample.labels.get("result") == "hit":
                    counters["cache_hits"] += sample.value
                elif sample.labels.get("result") == "miss":
                    counters["cache_misses"] += sample.value

    db_kind = "postgresql" if "postgresql" in settings.DATABASE_URL else "sqlite-async"
    return {
        "app_name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "environment": settings.APP_ENV,
        "services": {
            "database": {"status": "healthy" if db_ok else "down", "engine": db_kind},
            "cache": {"status": "healthy" if redis_ok else "fallback_memory", "engine": cache.backend_name},
            "worker": {
                "status": "celery_ready" if redis_ok else "async_in_process",
                "engine": "celery+redis" if redis_ok else "fastapi_asyncio",
            },
            "ai_engine": {
                "status": "live_llm" if provider != "local_coach" else "smart_local_mode",
                "active_provider": provider,
                "configured_providers": {
                    "openai": bool(settings.OPENAI_API_KEY),
                    "gemini": bool(settings.GEMINI_API_KEY),
                    "anthropic": bool(settings.ANTHROPIC_API_KEY),
                },
            },
        },
        "metrics": {k: int(v) if v.is_integer() else round(v, 2) for k, v in counters.items()},
    }
