from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field


# ---------- Auth ----------
class UserRegister(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=6, max_length=128)
    target_role: str = "Senior Full-Stack Engineer"


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class RefreshRequest(BaseModel):
    refresh_token: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    full_name: str
    role: str
    target_role: str
    xp_points: int
    streak_days: int
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


# ---------- Problems ----------
class ProblemSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    slug: str
    title: str
    track: str
    difficulty: str
    acceptance_rate: float
    estimated_minutes: int
    tags: list[str]
    companies: list[str]
    expected_time_complexity: str
    expected_space_complexity: str


class ProblemDetail(ProblemSummary):
    description: str
    constraints: list[str]
    examples: list[dict[str, Any]]
    hints: list[str]
    starter_code: dict[str, str]
    entry_function: str


# ---------- Interviews ----------
class InterviewCreate(BaseModel):
    problem_id: str
    persona: str = "staff_engineer"  # staff_engineer | supportive_mentor | faang_bar_raiser
    language: str = "python"


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    role: str
    content: str
    is_voice: bool
    signal_tag: str | None = None
    created_at: datetime


class InterviewOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    problem_id: str
    status: str
    persona: str
    language: str
    ai_provider: str
    code_snapshot: str
    phase: str
    hints_used: int
    tests_passed: int
    tests_total: int
    duration_seconds: int
    overall_score: float | None
    rubric_scores: dict[str, Any]
    debrief_report: dict[str, Any] | None
    report_job_status: str
    started_at: datetime
    ended_at: datetime | None
    messages: list[MessageOut] = []
    problem: ProblemDetail | None = None


class InterviewSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    problem_id: str
    problem_title: str = ""
    problem_difficulty: str = ""
    problem_track: str = ""
    status: str
    persona: str
    language: str
    hints_used: int
    tests_passed: int
    tests_total: int
    duration_seconds: int
    overall_score: float | None
    rubric_scores: dict[str, Any]
    report_job_status: str
    started_at: datetime
    ended_at: datetime | None


class CodeSyncRequest(BaseModel):
    code: str
    language: str | None = None
    duration_seconds: int | None = None


class ChatMessageRequest(BaseModel):
    content: str = Field(min_length=1, max_length=6000)
    code: str | None = None
    is_voice: bool = False
    provider: str | None = None
    api_key: str | None = None


# ---------- Code Execution ----------
class ExecuteCodeRequest(BaseModel):
    code: str = Field(min_length=1, max_length=40000)
    language: str = "python"
    problem_id: str | None = None
    session_id: str | None = None


class TestCaseResult(BaseModel):
    index: int
    input_preview: str
    expected: str
    actual: str
    passed: bool
    runtime_ms: float
    error: str | None = None


class ExecuteCodeResponse(BaseModel):
    status: str  # passed | partial | failed | error | timeout
    language: str
    passed_count: int
    total_count: int
    runtime_ms: float
    stdout: str
    stderr: str
    results: list[TestCaseResult]


# ---------- Code Review ----------
class CodeReviewRequest(BaseModel):
    title: str = "PR Code Review"
    language: str = "python"
    code: str = Field(min_length=1, max_length=40000)
    focus_areas: list[str] = ["bugs", "security", "performance", "clean_code"]
    provider: str | None = None
    api_key: str | None = None


class ReviewFinding(BaseModel):
    id: str
    line: int
    severity: str  # critical | warning | performance | security | style | info
    category: str
    title: str
    explanation: str
    suggestion: str
    code_snippet: str | None = None


class CodeReviewOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    language: str
    original_code: str
    refactored_code: str
    summary: str
    quality_score: float
    time_complexity: str
    space_complexity: str
    findings: list[dict[str, Any]]
    provider: str
    created_at: datetime


# ---------- Analytics ----------
class DashboardAnalytics(BaseModel):
    readiness_score: float
    total_interviews: int
    completed_interviews: int
    total_reviews: int
    avg_review_score: float
    tests_pass_rate: float
    xp_points: int
    streak_days: int
    radar_metrics: list[dict[str, Any]]
    score_trend: list[dict[str, Any]]
    track_breakdown: list[dict[str, Any]]
    recent_sessions: list[InterviewSummaryOut]
    recent_reviews: list[CodeReviewOut]
