from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import get_user_from_token_str
from app.core.database import AsyncSessionLocal
from app.core.logging import get_logger
from app.core.metrics import ACTIVE_WS_CONNECTIONS
from app.models import InterviewMessage, InterviewSession
from app.services.ai_engine import compute_rubric_update, stream_interview_reply

router = APIRouter()
logger = get_logger(__name__)


@router.websocket("/ws/interview/{session_id}")
async def interview_websocket(websocket: WebSocket, session_id: str):
    """Bidirectional real-time interview WebSocket supporting:
      - Voice/text candidate messages
      - Live code snapshot sync from Monaco
      - Token-by-token AI interviewer streaming
      - Live rubric score & phase telemetry updates
    """
    token = websocket.query_params.get("token", "")
    await websocket.accept()
    ACTIVE_WS_CONNECTIONS.inc()

    try:
        async with AsyncSessionLocal() as db:
            user = await get_user_from_token_str(token, db)
            if not user:
                await websocket.send_json({"type": "error", "detail": "Unauthorized WebSocket connection"})
                await websocket.close(code=4401)
                return

            sess_res = await db.execute(
                select(InterviewSession)
                .where(InterviewSession.id == session_id, InterviewSession.user_id == user.id)
                .options(selectinload(InterviewSession.messages), selectinload(InterviewSession.problem))
            )
            session = sess_res.scalar_one_or_none()
            if not session:
                await websocket.send_json({"type": "error", "detail": "Interview session not found"})
                await websocket.close(code=4404)
                return

            await websocket.send_json(
                {
                    "type": "connected",
                    "session_id": session.id,
                    "phase": session.phase,
                    "rubric_scores": session.rubric_scores,
                    "ai_provider": session.ai_provider,
                }
            )
            logger.info("ws_connected", session_id=session_id, user_id=user.id)

            while True:
                data = await websocket.receive_json()
                msg_type = data.get("type")

                if msg_type == "ping":
                    await websocket.send_json({"type": "pong"})
                    continue

                if msg_type == "code_sync":
                    code = data.get("code", "")
                    lang = data.get("language")
                    dur = data.get("duration_seconds")
                    session.code_snapshot = code
                    if lang:
                        session.language = lang
                    if isinstance(dur, (int, float)):
                        session.duration_seconds = max(session.duration_seconds, int(dur))
                    await db.commit()
                    await websocket.send_json({"type": "code_synced", "bytes": len(code)})
                    continue

                if msg_type == "candidate_message":
                    content = (data.get("content") or "").strip()
                    if not content:
                        continue
                    is_voice = bool(data.get("is_voice", False))
                    if data.get("code") is not None:
                        session.code_snapshot = data["code"]
                    if data.get("language"):
                        session.language = data["language"]
                    req_provider = data.get("provider")
                    user_api_key = data.get("api_key")

                    # Refresh latest tests_passed/tests_total from DB
                    await db.refresh(session, attribute_names=["tests_passed", "tests_total", "hints_used", "rubric_scores"])

                    new_rubric, phase, signal = compute_rubric_update(
                        session.rubric_scores or {},
                        content,
                        session.code_snapshot,
                        session.language,
                        session.tests_passed,
                        session.tests_total,
                    )
                    session.rubric_scores = new_rubric
                    session.phase = phase

                    cand_msg = InterviewMessage(
                        session_id=session.id,
                        role="candidate",
                        content=content,
                        is_voice=is_voice,
                        signal_tag=signal,
                    )
                    db.add(cand_msg)
                    await db.commit()

                    # Send live rubric update immediately before streaming reply
                    await websocket.send_json(
                        {
                            "type": "rubric_update",
                            "rubric_scores": new_rubric,
                            "phase": phase,
                            "signal": signal,
                        }
                    )

                    await websocket.send_json({"type": "ai_stream_start"})

                    history_res = await db.execute(
                        select(InterviewMessage)
                        .where(InterviewMessage.session_id == session.id)
                        .order_by(InterviewMessage.created_at)
                    )
                    history = [{"role": m.role, "content": m.content} for m in history_res.scalars().all()]

                    chunks: list[str] = []
                    provider_used = session.ai_provider
                    async for token_chunk, prov in stream_interview_reply(
                        problem_title=session.problem.title if session.problem else session.problem_id,
                        problem_description=session.problem.description if session.problem else "",
                        expected_time=session.problem.expected_time_complexity if session.problem else "O(n)",
                        expected_space=session.problem.expected_space_complexity if session.problem else "O(n)",
                        hints=session.problem.hints if session.problem else [],
                        persona=session.persona,
                        history=history[:-1],
                        candidate_text=content,
                        code_snapshot=session.code_snapshot,
                        language=session.language,
                        tests_passed=session.tests_passed,
                        tests_total=session.tests_total,
                        hints_used=session.hints_used,
                        requested_provider=req_provider,
                        user_api_key=user_api_key,
                    ):
                        chunks.append(token_chunk)
                        provider_used = prov
                        await websocket.send_json({"type": "ai_token", "delta": token_chunk, "provider": prov})

                    full_text = "".join(chunks)
                    ai_msg = InterviewMessage(
                        session_id=session.id,
                        role="interviewer",
                        content=full_text,
                        signal_tag=signal,
                    )
                    db.add(ai_msg)
                    session.ai_provider = provider_used
                    await db.commit()
                    await db.refresh(ai_msg)

                    await websocket.send_json(
                        {
                            "type": "ai_stream_end",
                            "message_id": ai_msg.id,
                            "content": full_text,
                            "provider": provider_used,
                        }
                    )
    except WebSocketDisconnect:
        logger.info("ws_disconnected", session_id=session_id)
    except Exception as exc:
        logger.exception("ws_error", session_id=session_id, error=str(exc))
    finally:
        ACTIVE_WS_CONNECTIONS.dec()
