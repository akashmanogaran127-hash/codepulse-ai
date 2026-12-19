from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import PlainTextResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.core.cache import cache
from app.core.database import get_db
from app.core.metrics import INTERVIEW_SESSIONS_TOTAL
from app.models import InterviewMessage, InterviewSession, Problem, User
from app.schemas.schemas import (
    ChatMessageRequest,
    CodeSyncRequest,
    InterviewCreate,
    InterviewOut,
    InterviewSummaryOut,
)
from app.services.ai_engine import (
    compute_rubric_update,
    resolve_provider,
    stream_interview_reply,
)
from app.workers.tasks import build_debrief_report, dispatch_debrief_report

router = APIRouter(prefix="/interviews", tags=["Interviews"])


def _opening_prompt(problem: Problem, persona: str) -> str:
    intro = {
        "staff_engineer": f"Hi! I'm **Alex** (Staff Engineer). Today we'll tackle **{problem.title}** (`{problem.difficulty}`).",
        "supportive_mentor": f"Welcome! I'm **Maya**, your interview coach. We're going to work through **{problem.title}** together step-by-step.",
        "faang_bar_raiser": f"I'm **Jordan**, your Bar Raiser. We have {problem.estimated_minutes} minutes for **{problem.title}** — I'll be probing on invariants, Big-O, and scale.",
    }.get(persona, f"Let's begin **{problem.title}**.")
    return (
        f"{intro}\n\n"
        f"Before writing code, take 30 seconds to summarize the problem in your own words, "
        f"mention key constraints or edge cases, and share your initial time/space approach "
        f"(optimal target is `{problem.expected_time_complexity}` / `{problem.expected_space_complexity}`). "
        f"You can **speak via the microphone** or type below!"
    )


@router.post("", response_model=InterviewOut, status_code=status.HTTP_201_CREATED)
async def create_interview(
    payload: InterviewCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    prob_res = await db.execute(select(Problem).where(Problem.id == payload.problem_id))
    problem = prob_res.scalar_one_or_none()
    if not problem:
        raise HTTPException(status_code=404, detail="Problem not found")

    provider, _ = resolve_provider()
    starter = (problem.starter_code or {}).get(payload.language) or (problem.starter_code or {}).get("python", "")
    session = InterviewSession(
        user_id=user.id,
        problem_id=problem.id,
        status="active",
        persona=payload.persona,
        language=payload.language,
        ai_provider=provider,
        code_snapshot=starter,
        tests_total=len(problem.test_cases or []),
    )
    db.add(session)
    await db.flush()

    opening = InterviewMessage(
        session_id=session.id,
        role="interviewer",
        content=_opening_prompt(problem, payload.persona),
        signal_tag="kickoff",
    )
    db.add(opening)
    await db.commit()

    INTERVIEW_SESSIONS_TOTAL.labels(track=problem.track, difficulty=problem.difficulty).inc()

    refreshed = await db.execute(
        select(InterviewSession)
        .where(InterviewSession.id == session.id)
        .options(selectinload(InterviewSession.messages), selectinload(InterviewSession.problem))
    )
    return InterviewOut.model_validate(refreshed.scalar_one())


@router.get("", response_model=list[InterviewSummaryOut])
async def list_interviews(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(InterviewSession)
        .where(InterviewSession.user_id == user.id)
        .options(selectinload(InterviewSession.problem))
        .order_by(InterviewSession.started_at.desc())
        .limit(40)
    )
    sessions = result.scalars().all()
    items = []
    for s in sessions:
        out = InterviewSummaryOut.model_validate(s)
        if s.problem:
            out.problem_title = s.problem.title
            out.problem_difficulty = s.problem.difficulty
            out.problem_track = s.problem.track
        items.append(out)
    return items


@router.get("/{session_id}", response_model=InterviewOut)
async def get_interview(
    session_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(InterviewSession)
        .where(InterviewSession.id == session_id, InterviewSession.user_id == user.id)
        .options(selectinload(InterviewSession.messages), selectinload(InterviewSession.problem))
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Interview session not found")
    return InterviewOut.model_validate(session)


@router.post("/{session_id}/code")
async def sync_code(
    session_id: str,
    payload: CodeSyncRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(InterviewSession).where(
            InterviewSession.id == session_id, InterviewSession.user_id == user.id
        )
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Interview session not found")
    session.code_snapshot = payload.code
    if payload.language:
        session.language = payload.language
    if payload.duration_seconds is not None:
        session.duration_seconds = max(session.duration_seconds, payload.duration_seconds)
    await db.commit()
    return {"status": "synced", "bytes": len(payload.code)}


@router.post("/{session_id}/hint")
async def request_hint(
    session_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(InterviewSession)
        .where(InterviewSession.id == session_id, InterviewSession.user_id == user.id)
        .options(selectinload(InterviewSession.problem))
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Interview session not found")

    hints = (session.problem.hints if session.problem else None) or [
        "Break the problem into a clear invariant and check what data structure removes repeated scans."
    ]
    idx = min(session.hints_used, len(hints) - 1)
    hint_text = hints[idx]
    session.hints_used += 1

    msg = InterviewMessage(
        session_id=session.id,
        role="interviewer",
        content=f"💡 **Hint {idx + 1}:** {hint_text}",
        signal_tag="hint",
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)
    return {
        "hint": hint_text,
        "hints_used": session.hints_used,
        "hints_remaining": max(0, len(hints) - session.hints_used),
        "message_id": msg.id,
    }


@router.post("/{session_id}/messages")
async def post_message_rest(
    session_id: str,
    payload: ChatMessageRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """REST fallback for sending interview messages when WebSocket isn't active."""
    result = await db.execute(
        select(InterviewSession)
        .where(InterviewSession.id == session_id, InterviewSession.user_id == user.id)
        .options(selectinload(InterviewSession.messages), selectinload(InterviewSession.problem))
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Interview session not found")

    if payload.code is not None:
        session.code_snapshot = payload.code

    cand_msg = InterviewMessage(
        session_id=session.id,
        role="candidate",
        content=payload.content,
        is_voice=payload.is_voice,
    )
    db.add(cand_msg)

    new_rubric, phase, signal = compute_rubric_update(
        session.rubric_scores or {},
        payload.content,
        session.code_snapshot,
        session.language,
        session.tests_passed,
        session.tests_total,
    )
    session.rubric_scores = new_rubric
    session.phase = phase
    cand_msg.signal_tag = signal

    history = [{"role": m.role, "content": m.content} for m in session.messages]
    chunks: list[str] = []
    provider_used = "local_coach"
    async for tok, prov in stream_interview_reply(
        problem_title=session.problem.title if session.problem else session.problem_id,
        problem_description=session.problem.description if session.problem else "",
        expected_time=session.problem.expected_time_complexity if session.problem else "O(n)",
        expected_space=session.problem.expected_space_complexity if session.problem else "O(n)",
        hints=session.problem.hints if session.problem else [],
        persona=session.persona,
        history=history,
        candidate_text=payload.content,
        code_snapshot=session.code_snapshot,
        language=session.language,
        tests_passed=session.tests_passed,
        tests_total=session.tests_total,
        hints_used=session.hints_used,
        requested_provider=payload.provider,
        user_api_key=payload.api_key,
    ):
        chunks.append(tok)
        provider_used = prov

    reply_text = "".join(chunks)
    ai_msg = InterviewMessage(
        session_id=session.id,
        role="interviewer",
        content=reply_text,
        signal_tag=signal,
    )
    db.add(ai_msg)
    session.ai_provider = provider_used
    await db.commit()
    return {
        "reply": reply_text,
        "provider": provider_used,
        "rubric_scores": new_rubric,
        "phase": phase,
        "signal": signal,
    }


@router.post("/{session_id}/end", response_model=InterviewOut)
async def end_interview(
    session_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(InterviewSession)
        .where(InterviewSession.id == session_id, InterviewSession.user_id == user.id)
        .options(selectinload(InterviewSession.messages), selectinload(InterviewSession.problem))
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Interview session not found")

    session.status = "completed"
    session.ended_at = datetime.now(timezone.utc)
    if session.started_at:
        started = session.started_at
        if started.tzinfo is None:
            started = started.replace(tzinfo=timezone.utc)
        elapsed = int((session.ended_at - started).total_seconds())
        session.duration_seconds = max(session.duration_seconds, max(1, elapsed))

    # Build immediate report synchronously so UI renders instant debrief,
    # while also recording background worker job path.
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

    # Award XP
    user.xp_points += 150 + int(report["overall_score"])
    await db.commit()

    # Also dispatch background worker refresh if Celery/Redis broker is online
    redis_ok = await cache.ping()
    if redis_ok:
        await dispatch_debrief_report(session.id, redis_available=True)

    await db.refresh(session)
    return InterviewOut.model_validate(session)


@router.get("/{session_id}/export", response_class=PlainTextResponse)
async def export_debrief_markdown(
    session_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(InterviewSession)
        .where(InterviewSession.id == session_id, InterviewSession.user_id == user.id)
        .options(selectinload(InterviewSession.messages), selectinload(InterviewSession.problem))
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Interview session not found")

    report = session.debrief_report or {}
    title = session.problem.title if session.problem else session.problem_id
    lines = [
        f"# CodePulse AI — Interview Debrief: {title}",
        "",
        f"- **Verdict:** {report.get('verdict', 'Pending')}",
        f"- **Overall Score:** {session.overall_score or 0}/100",
        f"- **Level Signal:** {report.get('level_signal', 'N/A')}",
        f"- **Tests Passed:** {session.tests_passed}/{session.tests_total}",
        f"- **Hints Used:** {session.hints_used}",
        f"- **Language:** {session.language}",
        "",
        "## Strengths",
        *[f"- {s}" for s in report.get("strengths", [])],
        "",
        "## Growth Areas",
        *[f"- {g}" for g in report.get("growth_areas", [])],
        "",
        "## Final Code Snapshot",
        f"```{session.language}",
        session.code_snapshot,
        "```",
        "",
        "## Transcript",
    ]
    for m in session.messages:
        speaker = "AI Interviewer" if m.role == "interviewer" else "Candidate"
        voice_badge = " (Voice)" if m.is_voice else ""
        lines.append(f"**{speaker}{voice_badge}:** {m.content}\n")

    return PlainTextResponse(
        content="\n".join(lines),
        media_type="text/markdown",
        headers={"Content-Disposition": f'attachment; filename="debrief-{session.id[:8]}.md"'},
    )
