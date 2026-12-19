import asyncio
from datetime import datetime, timezone
from typing import Any

from app.core.logging import get_logger
from app.core.metrics import BACKGROUND_JOBS_TOTAL
from app.workers.celery_app import celery_app

logger = get_logger(__name__)


def build_debrief_report(
    problem_title: str,
    difficulty: str,
    expected_time: str,
    expected_space: str,
    rubric: dict[str, Any],
    tests_passed: int,
    tests_total: int,
    hints_used: int,
    message_count: int,
    code_snapshot: str,
) -> dict[str, Any]:
    """Deterministic structured hiring-committee debrief generator."""
    scores = {k: float(v) for k, v in rubric.items()}
    avg_score = round(sum(scores.values()) / max(len(scores), 1), 1)

    if avg_score >= 82:
        verdict = "Strong Hire"
        level_signal = "Staff / Senior L5+"
    elif avg_score >= 68:
        verdict = "Hire"
        level_signal = "Mid-Senior L4"
    elif avg_score >= 54:
        verdict = "Leaning Hire"
        level_signal = "Mid L3–L4"
    else:
        verdict = "Needs Practice"
        level_signal = "Foundational Prep"

    strengths: list[str] = []
    growth_areas: list[str] = []

    if tests_total > 0 and tests_passed == tests_total:
        strengths.append(f"Passed all {tests_total}/{tests_total} functional test cases cleanly.")
    elif tests_passed > 0:
        growth_areas.append(
            f"Only {tests_passed}/{tests_total} test cases passed — validate edge cases before finalizing."
        )
    else:
        growth_areas.append("Execute tests early and verify your solution against boundary inputs.")

    if scores.get("optimization", 0) >= 72:
        strengths.append(f"Strong algorithmic efficiency targeting {expected_time} time / {expected_space} space.")
    else:
        growth_areas.append(
            f"Revisit complexity tradeoffs to reach the optimal {expected_time} time / {expected_space} space bound."
        )

    if scores.get("communication", 0) >= 72:
        strengths.append("Clear structured communication explaining thought process and tradeoffs.")
    else:
        growth_areas.append("Narrate invariants, assumptions, and dry-run steps more explicitly aloud.")

    if hints_used == 0:
        strengths.append("Solved independently with zero hints requested.")
    else:
        growth_areas.append(f"Used {hints_used} hint(s) — practice pausing to identify patterns before asking.")

    if "TODO" in code_snapshot:
        growth_areas.append("Left TODO markers in final submission; clean up unfinished code before debrief.")

    if not strengths:
        strengths.append("Engaged with the prompt and established an initial working direction.")
    if not growth_areas:
        growth_areas.append("Explore distributed scale, concurrency, and observability follow-ups.")

    next_steps = [
        f"Re-implement '{problem_title}' from scratch in under 18 minutes without hints.",
        "Practice narrating time/space complexity before writing the first line of code.",
        "Run your solution through the AI Code Review Lab to inspect style, typing, and security.",
    ]

    return {
        "verdict": verdict,
        "level_signal": level_signal,
        "overall_score": avg_score,
        "difficulty": difficulty,
        "tests_summary": f"{tests_passed}/{tests_total} passed",
        "hints_used": hints_used,
        "turns_completed": message_count,
        "target_complexity": {"time": expected_time, "space": expected_space},
        "strengths": strengths,
        "growth_areas": growth_areas,
        "next_steps": next_steps,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


@celery_app.task(name="codepulse.generate_interview_report")
def generate_interview_report_task(session_id: str) -> dict[str, Any]:
    """Celery task executed by distributed workers when Redis broker is active."""
    logger.info("celery_report_task_started", session_id=session_id)
    BACKGROUND_JOBS_TOTAL.labels(
        job_name="generate_interview_report", backend="celery", status="started"
    ).inc()
    return asyncio.run(_generate_and_persist(session_id, backend="celery"))


async def _generate_and_persist(session_id: str, backend: str = "async_fallback") -> dict[str, Any]:
    from sqlalchemy import select
    from sqlalchemy.orm import selectinload

    from app.core.database import AsyncSessionLocal
    from app.models import InterviewSession

    async with AsyncSessionLocal() as db:
        stmt = (
            select(InterviewSession)
            .where(InterviewSession.id == session_id)
            .options(selectinload(InterviewSession.problem), selectinload(InterviewSession.messages))
        )
        result = await db.execute(stmt)
        session = result.scalar_one_or_none()
        if not session:
            BACKGROUND_JOBS_TOTAL.labels(
                job_name="generate_interview_report", backend=backend, status="missing"
            ).inc()
            return {"status": "not_found"}

        report = build_debrief_report(
            problem_title=session.problem.title if session.problem else session.problem_id,
            difficulty=session.problem.difficulty if session.problem else "Medium",
            expected_time=session.problem.expected_time_complexity if session.problem else "O(n)",
            expected_space=session.problem.expected_space_complexity if session.problem else "O(n)",
            rubric=session.rubric_scores or {},
            tests_passed=session.tests_passed,
            tests_total=session.tests_total,
            hints_used=session.hints_used,
            message_count=len(session.messages),
            code_snapshot=session.code_snapshot,
        )
        session.debrief_report = report
        session.overall_score = report["overall_score"]
        session.report_job_status = "completed"
        await db.commit()

        BACKGROUND_JOBS_TOTAL.labels(
            job_name="generate_interview_report", backend=backend, status="completed"
        ).inc()
        logger.info("debrief_report_generated", session_id=session_id, backend=backend, score=report["overall_score"])
        return report


async def dispatch_debrief_report(session_id: str, redis_available: bool = False) -> str:
    """Dispatch to Celery if Redis broker is online, otherwise run cleanly in-process."""
    if redis_available:
        try:
            generate_interview_report_task.delay(session_id)
            return "celery"
        except Exception as exc:
            logger.warning("celery_dispatch_failed_fallback", error=str(exc))

    asyncio.create_task(_generate_and_persist(session_id, backend="async_fallback"))
    return "async_fallback"
