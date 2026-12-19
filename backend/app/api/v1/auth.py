from datetime import datetime, timedelta, timezone
from uuid import uuid4

import jwt
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.models import CodeReviewRecord, InterviewMessage, InterviewSession, RefreshToken, User
from app.schemas.schemas import (
    RefreshRequest,
    TokenResponse,
    UserLogin,
    UserOut,
    UserRegister,
)
from app.services.ast_analyzer import run_static_analysis
from app.services.seed_data import REVIEW_PRESETS

router = APIRouter(prefix="/auth", tags=["Authentication"])


async def _issue_tokens(user: User, db: AsyncSession) -> TokenResponse:
    access = create_access_token(subject=user.id, role=user.role)
    refresh, jti, expires_at = create_refresh_token(subject=user.id)
    db.add(RefreshToken(jti=jti, user_id=user.id, expires_at=expires_at))
    await db.commit()
    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserOut.model_validate(user),
    )


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: UserRegister, db: AsyncSession = Depends(get_db)):
    existing = await db.execute(select(User).where(User.email == payload.email.lower()))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Email is already registered")

    user = User(
        email=payload.email.lower(),
        full_name=payload.full_name.strip(),
        hashed_password=hash_password(payload.password),
        role="candidate",
        target_role=payload.target_role,
        xp_points=120,
        streak_days=1,
    )
    db.add(user)
    await db.flush()
    return await _issue_tokens(user, db)


@router.post("/login", response_model=TokenResponse)
async def login(payload: UserLogin, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == payload.email.lower()))
    user = result.scalar_one_or_none()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account disabled")
    return await _issue_tokens(user, db)


@router.post("/demo-login", response_model=TokenResponse)
async def demo_login(db: AsyncSession = Depends(get_db)):
    """One-click demo account populated with realistic interview sessions & code reviews."""
    demo_email = "demo@codepulse.ai"
    result = await db.execute(select(User).where(User.email == demo_email))
    user = result.scalar_one_or_none()

    if not user:
        user = User(
            id=str(uuid4()),
            email=demo_email,
            full_name="Alex Rivera",
            hashed_password=hash_password("DemoPass2026!"),
            role="candidate",
            target_role="Staff Full-Stack Engineer",
            xp_points=2480,
            streak_days=9,
        )
        db.add(user)
        await db.flush()

        # Seed realistic completed interview sessions for rich charts on first launch
        now = datetime.now(timezone.utc)
        demo_sessions = [
            {
                "problem_id": "two-sum-stream",
                "days_ago": 8,
                "score": 68.5,
                "passed": 3,
                "total": 4,
                "hints": 2,
                "dur": 1240,
                "rubric": {"clarity": 70, "correctness": 72, "optimization": 64, "edge_cases": 62, "communication": 74},
            },
            {
                "problem_id": "valid-parentheses",
                "days_ago": 6,
                "score": 76.2,
                "passed": 5,
                "total": 5,
                "hints": 1,
                "dur": 980,
                "rubric": {"clarity": 78, "correctness": 88, "optimization": 74, "edge_cases": 70, "communication": 71},
            },
            {
                "problem_id": "merge-intervals",
                "days_ago": 4,
                "score": 81.0,
                "passed": 4,
                "total": 4,
                "hints": 1,
                "dur": 1520,
                "rubric": {"clarity": 80, "correctness": 89, "optimization": 79, "edge_cases": 76, "communication": 81},
            },
            {
                "problem_id": "rate-limiter-sliding-window",
                "days_ago": 2,
                "score": 87.4,
                "passed": 4,
                "total": 4,
                "hints": 0,
                "dur": 1860,
                "rubric": {"clarity": 88, "correctness": 92, "optimization": 86, "edge_cases": 82, "communication": 89},
            },
        ]
        for ds in demo_sessions:
            started = now - timedelta(days=ds["days_ago"])
            sess = InterviewSession(
                user_id=user.id,
                problem_id=ds["problem_id"],
                status="completed",
                persona="staff_engineer",
                language="python",
                ai_provider="local_coach",
                code_snapshot="# Completed session snapshot\n",
                phase="scale_followup",
                hints_used=ds["hints"],
                tests_passed=ds["passed"],
                tests_total=ds["total"],
                duration_seconds=ds["dur"],
                overall_score=ds["score"],
                rubric_scores=ds["rubric"],
                report_job_status="completed",
                debrief_report={
                    "verdict": "Strong Hire" if ds["score"] >= 82 else "Hire",
                    "level_signal": "Staff / Senior L5+" if ds["score"] >= 82 else "Mid-Senior L4",
                    "overall_score": ds["score"],
                    "tests_summary": f"{ds['passed']}/{ds['total']} passed",
                    "hints_used": ds["hints"],
                    "strengths": [
                        f"Clean algorithmic progression achieving {ds['passed']}/{ds['total']} passing tests.",
                        "Strong articulation of tradeoffs, invariants, and production resilience.",
                    ],
                    "growth_areas": [
                        "Explicitly cover malformed input validation and monitoring hooks.",
                    ],
                    "next_steps": [
                        "Tackle Distributed LRU Cache under the FAANG Bar Raiser persona.",
                    ],
                },
                started_at=started,
                ended_at=started + timedelta(seconds=ds["dur"]),
            )
            db.add(sess)
            await db.flush()
            db.add(
                InterviewMessage(
                    session_id=sess.id,
                    role="interviewer",
                    content=f"Welcome back! Let's walk through `{ds['problem_id']}` at production scale.",
                    created_at=started,
                )
            )

        # Seed one code review history item
        preset = REVIEW_PRESETS[0]
        analysis = run_static_analysis(preset["code"], preset["language"])
        db.add(
            CodeReviewRecord(
                user_id=user.id,
                title=preset["title"],
                language=preset["language"],
                original_code=preset["code"],
                refactored_code=analysis["refactored_code"],
                summary=analysis["summary"],
                quality_score=analysis["quality_score"],
                time_complexity=analysis["time_complexity"],
                space_complexity=analysis["space_complexity"],
                findings=analysis["findings"],
                provider="local_ast",
            )
        )
        await db.commit()

    return await _issue_tokens(user, db)


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(payload: RefreshRequest, db: AsyncSession = Depends(get_db)):
    """Rotate refresh token — revokes old JTI and issues a fresh token pair."""
    try:
        decoded = decode_token(payload.refresh_token)
        if decoded.get("type") != "refresh":
            raise HTTPException(status_code=401, detail="Invalid refresh token type")
        jti = decoded.get("jti")
        user_id = decoded.get("sub")
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token") from exc

    tok_res = await db.execute(select(RefreshToken).where(RefreshToken.jti == jti))
    stored = tok_res.scalar_one_or_none()
    if not stored or stored.revoked:
        raise HTTPException(status_code=401, detail="Refresh token has been revoked")

    user_res = await db.execute(select(User).where(User.id == user_id, User.is_active.is_(True)))
    user = user_res.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    stored.revoked = True
    return await _issue_tokens(user, db)


@router.post("/logout")
async def logout(payload: RefreshRequest, db: AsyncSession = Depends(get_db)):
    try:
        decoded = decode_token(payload.refresh_token)
        jti = decoded.get("jti")
        if jti:
            res = await db.execute(select(RefreshToken).where(RefreshToken.jti == jti))
            stored = res.scalar_one_or_none()
            if stored:
                stored.revoked = True
                await db.commit()
    except jwt.InvalidTokenError:
        pass
    return {"status": "logged_out"}


@router.get("/me", response_model=UserOut)
async def get_me(user: User = Depends(get_current_user)):
    return UserOut.model_validate(user)
