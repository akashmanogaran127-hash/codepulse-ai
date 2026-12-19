import asyncio
import json
from collections.abc import AsyncGenerator

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.logging import get_logger
from app.core.metrics import AI_STREAM_TOKENS_TOTAL, CODE_REVIEWS_TOTAL
from app.models import CodeReviewRecord, User
from app.schemas.schemas import CodeReviewOut, CodeReviewRequest
from app.services.ai_engine import (
    generate_review_with_llm,
    generate_review_with_local_ast,
    resolve_provider,
)

logger = get_logger(__name__)

router = APIRouter(prefix="/reviews", tags=["Code Review Lab"])


def _sse_event(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


@router.get("", response_model=list[CodeReviewOut])
async def list_reviews(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(CodeReviewRecord)
        .where(CodeReviewRecord.user_id == user.id)
        .order_by(CodeReviewRecord.created_at.desc())
        .limit(30)
    )
    return [CodeReviewOut.model_validate(r) for r in result.scalars().all()]


@router.get("/{review_id}", response_model=CodeReviewOut)
async def get_review(
    review_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(CodeReviewRecord).where(
            CodeReviewRecord.id == review_id, CodeReviewRecord.user_id == user.id
        )
    )
    record = result.scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=404, detail="Code review not found")
    return CodeReviewOut.model_validate(record)


@router.post("/stream")
async def stream_code_review(
    payload: CodeReviewRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Server-Sent Events (SSE) endpoint streaming multi-stage AI code review & refactor diff."""
    provider, api_key = resolve_provider(payload.provider, payload.api_key)

    async def event_generator() -> AsyncGenerator[str, None]:
        yield _sse_event("stage", {"stage": "parsing", "label": "Parsing AST & control-flow graph...", "progress": 18})
        await asyncio.sleep(0.15)

        used_provider = "local_ast"
        if provider in {"openai", "gemini"} and api_key:
            yield _sse_event(
                "stage",
                {"stage": "security", "label": f"Calling live {provider.upper()} security & code analyzer...", "progress": 42},
            )
            try:
                analysis = await generate_review_with_llm(
                    code=payload.code,
                    language=payload.language,
                    provider=provider,
                    api_key=api_key,
                    focus_areas=payload.focus_areas,
                )
                used_provider = provider
            except Exception as exc:
                logger.warning("llm_review_failed_fallback_ast", provider=provider, error=str(exc))
                analysis = await asyncio.to_thread(
                    generate_review_with_local_ast, payload.code, payload.language
                )
                analysis["summary"] = (
                    f"[Live {provider} call failed — fell back to AST scan] {analysis['summary']}"
                )
        else:
            yield _sse_event(
                "stage",
                {"stage": "security", "label": "Scanning OWASP security patterns & secrets (AST)...", "progress": 42},
            )
            await asyncio.sleep(0.18)
            analysis = await asyncio.to_thread(
                generate_review_with_local_ast, payload.code, payload.language
            )

        yield _sse_event(
            "metrics",
            {
                "quality_score": analysis["quality_score"],
                "time_complexity": analysis["time_complexity"],
                "space_complexity": analysis["space_complexity"],
                "total_findings": len(analysis["findings"]),
            },
        )

        yield _sse_event("stage", {"stage": "findings", "label": "Streaming line-level review annotations...", "progress": 65})
        for finding in analysis["findings"]:
            yield _sse_event("finding", finding)
            AI_STREAM_TOKENS_TOTAL.labels(provider=provider, feature="code_review").inc()
            await asyncio.sleep(0.11)

        yield _sse_event("stage", {"stage": "refactor", "label": "Synthesizing production refactor diff...", "progress": 88})
        refactored = analysis["refactored_code"]
        chunk_size = max(24, len(refactored) // 18)
        for i in range(0, len(refactored), chunk_size):
            yield _sse_event("refactor_chunk", {"delta": refactored[i : i + chunk_size]})
            AI_STREAM_TOKENS_TOTAL.labels(provider=provider, feature="code_review").inc()
            await asyncio.sleep(0.03)

        # Persist completed review record
        record = CodeReviewRecord(
            user_id=user.id,
            title=payload.title.strip() or "PR Code Review",
            language=payload.language,
            original_code=payload.code,
            refactored_code=refactored,
            summary=analysis["summary"],
            quality_score=analysis["quality_score"],
            time_complexity=analysis["time_complexity"],
            space_complexity=analysis["space_complexity"],
            findings=analysis["findings"],
            provider=used_provider,
        )
        db.add(record)
        user.xp_points += 40
        await db.commit()
        await db.refresh(record)

        CODE_REVIEWS_TOTAL.labels(language=payload.language, provider=record.provider).inc()

        yield _sse_event(
            "complete",
            {
                "progress": 100,
                "review": CodeReviewOut.model_validate(record).model_dump(mode="json"),
            },
        )

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
