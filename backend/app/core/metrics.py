from prometheus_client import CONTENT_TYPE_LATEST, Counter, Gauge, Histogram, generate_latest

HTTP_REQUESTS_TOTAL = Counter(
    "codepulse_http_requests_total",
    "Total HTTP requests processed",
    ["method", "endpoint", "status_code"],
)

HTTP_REQUEST_DURATION_SECONDS = Histogram(
    "codepulse_http_request_duration_seconds",
    "HTTP request latency in seconds",
    ["method", "endpoint"],
    buckets=(0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0),
)

ACTIVE_WS_CONNECTIONS = Gauge(
    "codepulse_active_websocket_connections",
    "Number of active real-time interview WebSocket connections",
)

AI_STREAM_TOKENS_TOTAL = Counter(
    "codepulse_ai_stream_tokens_total",
    "Total streamed AI tokens across interviews and code reviews",
    ["provider", "feature"],
)

CODE_EXECUTIONS_TOTAL = Counter(
    "codepulse_code_executions_total",
    "Total sandboxed code execution runs",
    ["language", "status"],
)

CODE_REVIEWS_TOTAL = Counter(
    "codepulse_code_reviews_total",
    "Total AI code reviews completed",
    ["language", "provider"],
)

INTERVIEW_SESSIONS_TOTAL = Counter(
    "codepulse_interview_sessions_total",
    "Total interview sessions started",
    ["track", "difficulty"],
)

CACHE_OPERATIONS_TOTAL = Counter(
    "codepulse_cache_operations_total",
    "Cache hit/miss operations",
    ["backend", "result"],
)

BACKGROUND_JOBS_TOTAL = Counter(
    "codepulse_background_jobs_total",
    "Background jobs executed (Celery or local async fallback)",
    ["job_name", "backend", "status"],
)


def metrics_payload() -> tuple[bytes, str]:
    return generate_latest(), CONTENT_TYPE_LATEST
