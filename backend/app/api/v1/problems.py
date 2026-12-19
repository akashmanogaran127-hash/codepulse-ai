
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache
from app.core.database import get_db
from app.models import Problem
from app.schemas.schemas import ProblemDetail, ProblemSummary
from app.services.seed_data import REVIEW_PRESETS

router = APIRouter(tags=["Problems & Presets"])


@router.get("/problems", response_model=list[ProblemSummary])
async def list_problems(
    track: str | None = Query(default=None),
    difficulty: str | None = Query(default=None),
    search: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    cache_key = f"problems:{track or 'all'}:{difficulty or 'all'}:{search or ''}"
    cached = await cache.get_json(cache_key)
    if cached is not None:
        return cached

    stmt = select(Problem).order_by(Problem.difficulty.asc(), Problem.title.asc())
    if track and track.lower() != "all":
        stmt = stmt.where(Problem.track == track)
    if difficulty and difficulty.lower() != "all":
        stmt = stmt.where(Problem.difficulty == difficulty)

    result = await db.execute(stmt)
    problems = result.scalars().all()
    if search:
        q = search.lower()
        problems = [
            p
            for p in problems
            if q in p.title.lower()
            or q in p.track.lower()
            or any(q in t.lower() for t in (p.tags or []))
            or any(q in c.lower() for c in (p.companies or []))
        ]

    payload = [ProblemSummary.model_validate(p).model_dump(mode="json") for p in problems]
    await cache.set_json(cache_key, payload, ttl_seconds=120)
    return payload


@router.get("/problems/{problem_id}", response_model=ProblemDetail)
async def get_problem(problem_id: str, db: AsyncSession = Depends(get_db)):
    cache_key = f"problem:{problem_id}"
    cached = await cache.get_json(cache_key)
    if cached is not None:
        return cached

    result = await db.execute(select(Problem).where(Problem.id == problem_id))
    problem = result.scalar_one_or_none()
    if not problem:
        raise HTTPException(status_code=404, detail="Problem not found")

    payload = ProblemDetail.model_validate(problem).model_dump(mode="json")
    await cache.set_json(cache_key, payload, ttl_seconds=300)
    return payload


@router.get("/review-presets")
async def get_review_presets():
    return REVIEW_PRESETS
