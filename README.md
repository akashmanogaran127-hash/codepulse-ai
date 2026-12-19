# CodePulse AI — Real-Time AI Interview & Code Review Coach

A production-grade full-stack platform combining **real-time voice/streaming technical interviews**, **sandboxed code execution**, **SSE-streamed AST/OWASP code reviews with Monaco Diff**, and an **enterprise FastAPI backend** built to modern IT industry standards.

## Architecture Overview

```mermaid
flowchart LR
  UI["React 18 + TypeScript Studio<br/>(Monaco IDE · Diff · Recharts · Voice)"]
  NGX["Nginx / Vite Proxy"]
  API["FastAPI Async API<br/>(JWT Rotation · Rate Limit · Structlog)"]
  WS["WebSocket Engine<br/>(/ws/interview/:id)"]
  SSE["SSE Review Stream<br/>(/api/v1/reviews/stream)"]
  EXEC["Sandboxed Runner<br/>(Python AST + Node.js)"]
  AI["Multi-Provider AI Engine<br/>(OpenAI · Gemini · Zero-Key AST Coach)"]
  DB[("PostgreSQL 16 / SQLite Async<br/>SQLAlchemy 2.0 + Alembic")]
  REDIS[("Redis 7<br/>Cache & Sliding-Window RL")]
  CELERY["Celery Worker<br/>(Async Debrief Jobs)"]
  PROM["Prometheus + Grafana<br/>(/metrics · /health/ready)"]

  UI <--> NGX
  NGX <--> API
  NGX <--> WS
  NGX <--> SSE
  API --> EXEC
  WS --> AI
  SSE --> AI
  API --> DB
  API --> REDIS
  API --> CELERY
  PROM --> API
```

## Enterprise Tech Stack

### Backend (`/backend`)
- **Framework**: FastAPI async + Uvicorn / Gunicorn (`lifespan`, OpenAPI `/docs`)
- **Database & Migrations**: SQLAlchemy 2.0 Async (`asyncpg` for Postgres 16 in Docker, `aiosqlite` zero-setup locally) + **Alembic**
- **Auth & Security**: JWT Access + Refresh Token **rotation & revocation** (`PyJWT` + `bcrypt`), CORS, Security Headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`), Request ID correlation
- **Caching & Rate Limiting**: **Redis 7** sliding-window rate limiter & JSON query cache with transparent in-memory TTL fallback
- **Background Jobs**: **Celery** distributed worker definitions with automatic async in-process fallback when Redis broker isn't running
- **Real-Time Streaming**: Bidirectional **WebSocket** interview coach (`/ws/interview/{id}`) + **Server-Sent Events (SSE)** code review streaming (`/api/v1/reviews/stream`)
- **Observability**: Structured JSON logs (`structlog`), **Prometheus** metrics (`/metrics`), `/health/live` & `/health/ready` probes
- **Testing & Linting**: `pytest` + `pytest-asyncio` + `httpx`, `ruff`

### Frontend (`/frontend`)
- **Framework**: React 18 + TypeScript + Vite + Tailwind CSS + Framer Motion
- **IDE Experience**: `@monaco-editor/react` (live code editor + side-by-side **Diff Editor** for AI refactors)
- **Voice & Audio**: Web Audio API `AnalyserNode` **live canvas waveform visualizer**, Web Speech API STT (mic input), Web SpeechSynthesis TTS (auto-speak replies)
- **Analytics**: **Recharts** radar charts & trend area charts
- **State**: Zustand store with persistent AI provider & voice preferences

### DevOps & CI/CD
- Multi-stage non-root **Dockerfiles** (`backend/Dockerfile`, `frontend/Dockerfile` + `nginx.conf`)
- Full **`docker-compose.yml`**: PostgreSQL 16, Redis 7, FastAPI API, Celery Worker, Nginx/React, Prometheus, Grafana
- **GitHub Actions CI** (`.github/workflows/ci.yml`): Ruff lint, pytest suite, TypeScript typecheck & production build

## Quick Start (Zero-Setup Local Mode)

No Docker or paid API key required — **Smart Local AST & Interview Coach** works immediately out of the box!

### One-click (Windows)
```powershell
.\start-dev.ps1
```

### Manual
```powershell
# Terminal 1 — Backend
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000

# Terminal 2 — Frontend
cd frontend
npm.cmd run dev
```

Open **http://localhost:5173** and click **"Launch Instant Demo Workspace"**!
- Interactive API Docs: **http://127.0.0.1:8000/docs**
- Prometheus Metrics: **http://127.0.0.1:8000/metrics**

## Full Production Stack (Docker Compose)
```bash
cp backend/.env.example backend/.env
# Optionally set OPENAI_API_KEY or GEMINI_API_KEY inside .env
docker compose up --build
```
- Frontend (Nginx): `http://localhost:3000`
- FastAPI API: `http://localhost:8000/docs`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3001` (`admin` / `admin`)

## Running Tests & Quality Checks
```powershell
# Backend lint & tests
cd backend
.\.venv\Scripts\python.exe -m ruff check app tests
.\.venv\Scripts\python.exe -m pytest -v

# Frontend typecheck & build
cd frontend
npm.cmd run typecheck
npm.cmd run build
```

> **Security Note:** The local subprocess code runner includes AST import/call guardrails and strict execution timeouts for development convenience. For untrusted public traffic in production, isolate execution inside ephemeral Docker/gVisor/Firecracker containers.
