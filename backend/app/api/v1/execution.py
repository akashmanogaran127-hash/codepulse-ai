import asyncio

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import ExecutionLog, InterviewSession, Problem, User
from app.schemas.schemas import ExecuteCodeRequest, ExecuteCodeResponse
from app.services.code_runner import execute_code

router = APIRouter(prefix="/execute", tags=["Code Execution"])


@router.post("", response_model=ExecuteCodeResponse)
async def run_code(
    payload: ExecuteCodeRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    entry_function = "solution"
    test_cases: list[dict] = []

    if payload.problem_id:
        res = await db.execute(select(Problem).where(Problem.id == payload.problem_id))
        problem = res.scalar_one_or_none()
        if not problem:
            raise HTTPException(status_code=404, detail="Problem not found")
        entry_function = problem.entry_function
        test_cases = problem.test_cases or []

    # Execute in a worker thread so the async event loop never blocks
    result = await asyncio.to_thread(
        execute_code,
        payload.code,
        payload.language,
        entry_function,
        test_cases,
    )

    log = ExecutionLog(
        session_id=payload.session_id,
        user_id=user.id,
        language=payload.language,
        passed_count=result["passed_count"],
        total_count=result["total_count"],
        runtime_ms=result["runtime_ms"],
        status=result["status"],
    )
    db.add(log)

    if payload.session_id:
        sess_res = await db.execute(
            select(InterviewSession).where(
                InterviewSession.id == payload.session_id,
                InterviewSession.user_id == user.id,
            )
        )
        sess = sess_res.scalar_one_or_none()
        if sess:
            sess.code_snapshot = payload.code
            sess.language = payload.language
            sess.tests_passed = result["passed_count"]
            sess.tests_total = result["total_count"]
            rubric = dict(sess.rubric_scores or {})
            if result["total_count"] > 0:
                ratio = result["passed_count"] / result["total_count"]
                rubric["correctness"] = max(float(rubric.get("correctness", 50)), round(35 + ratio * 63, 1))
                if ratio == 1.0:
                    rubric["edge_cases"] = max(float(rubric.get("edge_cases", 50)), 80.0)
                sess.rubric_scores = rubric

    await db.commit()
    return ExecuteCodeResponse(**result)
