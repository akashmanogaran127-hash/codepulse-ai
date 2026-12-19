import os

# Use an isolated SQLite DB for tests and disable Redis ping delay
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./test_codepulse.db"
os.environ["REDIS_ENABLED"] = "false"
os.environ["APP_ENV"] = "test"

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.database import Base, engine
from app.main import app, seed_problems


@pytest.fixture(autouse=True, scope="module")
async def prepare_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    await seed_problems()
    yield
    await engine.dispose()
    if os.path.exists("./test_codepulse.db"):
        os.remove("./test_codepulse.db")


@pytest.mark.asyncio
async def test_health_and_metrics():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        live = await client.get("/health/live")
        assert live.status_code == 200
        assert live.json()["status"] == "alive"

        ready = await client.get("/health/ready")
        assert ready.status_code == 200
        assert ready.json()["database"] == "up"

        metrics = await client.get("/metrics")
        assert metrics.status_code == 200
        assert "codepulse_http_requests_total" in metrics.text


@pytest.mark.asyncio
async def test_auth_problems_interview_execute_review_flow():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Demo login
        auth = await client.post("/api/v1/auth/demo-login")
        assert auth.status_code == 200
        data = auth.json()
        token = data["access_token"]
        refresh = data["refresh_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Refresh token rotation
        rot = await client.post("/api/v1/auth/refresh", json={"refresh_token": refresh})
        assert rot.status_code == 200
        new_token = rot.json()["access_token"]
        headers = {"Authorization": f"Bearer {new_token}"}

        # Re-using revoked refresh token must fail
        reused = await client.post("/api/v1/auth/refresh", json={"refresh_token": refresh})
        assert reused.status_code == 401

        # Problems list
        probs = await client.get("/api/v1/problems")
        assert probs.status_code == 200
        assert len(probs.json()) >= 5

        # Start interview
        sess_res = await client.post(
            "/api/v1/interviews",
            json={"problem_id": "two-sum-stream", "persona": "staff_engineer", "language": "python"},
            headers=headers,
        )
        assert sess_res.status_code == 201
        session_id = sess_res.json()["id"]

        # Execute optimal Python code against real test cases
        optimal_code = (
            "def two_sum(nums, target):\n"
            "    seen = {}\n"
            "    for i, n in enumerate(nums):\n"
            "        if target - n in seen:\n"
            "            return [seen[target - n], i]\n"
            "        seen[n] = i\n"
            "    return []\n"
        )
        exec_res = await client.post(
            "/api/v1/execute",
            json={
                "code": optimal_code,
                "language": "python",
                "problem_id": "two-sum-stream",
                "session_id": session_id,
            },
            headers=headers,
        )
        assert exec_res.status_code == 200
        assert exec_res.json()["status"] == "passed"
        assert exec_res.json()["passed_count"] == 4

        # Send REST interview message
        msg_res = await client.post(
            f"/api/v1/interviews/{session_id}/messages",
            json={"content": "I used a hash map for O(n) time and O(n) space and checked duplicates.", "is_voice": True},
            headers=headers,
        )
        assert msg_res.status_code == 200
        assert len(msg_res.json()["reply"]) > 20

        # End interview & verify debrief report
        end_res = await client.post(f"/api/v1/interviews/{session_id}/end", headers=headers)
        assert end_res.status_code == 200
        assert end_res.json()["status"] == "completed"
        assert end_res.json()["debrief_report"]["verdict"] is not None

        # Stream SSE Code Review on vulnerable Python snippet
        vuln_code = 'SECRET = "supersecret123"\ndef bad(u, items=[]):\n    q = f"SELECT * FROM users WHERE id={u}"\n    try:\n        return eval(u)\n    except:\n        pass\n'
        async with client.stream(
            "POST",
            "/api/v1/reviews/stream",
            json={"title": "Security PR", "language": "python", "code": vuln_code},
            headers=headers,
        ) as resp:
            assert resp.status_code == 200
            body = await resp.aread()
            text_body = body.decode("utf-8")
            assert "event: finding" in text_body
            assert "SQL Injection" in text_body
            assert "event: complete" in text_body

        # Dashboard & system status
        dash = await client.get("/api/v1/analytics/dashboard", headers=headers)
        assert dash.status_code == 200
        assert dash.json()["completed_interviews"] >= 1

        sys_stat = await client.get("/api/v1/system/status")
        assert sys_stat.status_code == 200
        assert sys_stat.json()["services"]["database"]["status"] == "healthy"
