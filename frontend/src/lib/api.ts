import type {
  CodeReviewRecord,
  DashboardAnalytics,
  ExecuteCodeResponse,
  InterviewSession,
  InterviewSummary,
  ProblemDetail,
  ProblemSummary,
  ReviewFinding,
  ReviewPreset,
  SystemStatus,
  TokenResponse,
  User,
} from '../types';

const API_BASE = '/api/v1';

const getToken = () => localStorage.getItem('codepulse_access_token');
const getRefresh = () => localStorage.getItem('codepulse_refresh_token');

export function saveTokens(tokens: TokenResponse) {
  localStorage.setItem('codepulse_access_token', tokens.access_token);
  localStorage.setItem('codepulse_refresh_token', tokens.refresh_token);
}

export function clearTokens() {
  localStorage.removeItem('codepulse_access_token');
  localStorage.removeItem('codepulse_refresh_token');
}

async function refreshAccessToken(): Promise<boolean> {
  const refresh = getRefresh();
  if (!refresh) return false;
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refresh }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as TokenResponse;
    saveTokens(data);
    return true;
  } catch {
    return false;
  }
}

async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });

  if (res.status === 401 && retry && getRefresh()) {
    const ok = await refreshAccessToken();
    if (ok) return request<T>(path, init, false);
    clearTokens();
  }

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      detail = err.detail || detail;
    } catch {
      // ignore json parse error
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Auth
  demoLogin: () => request<TokenResponse>('/auth/demo-login', { method: 'POST' }, false),
  login: (email: string, password: string) =>
    request<TokenResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }, false),
  register: (payload: { email: string; full_name: string; password: string; target_role?: string }) =>
    request<TokenResponse>('/auth/register', { method: 'POST', body: JSON.stringify(payload) }, false),
  logout: () =>
    request<{ status: string }>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: getRefresh() || '' }),
    }),
  me: () => request<User>('/auth/me'),

  // Problems & Presets
  listProblems: (params?: { track?: string; difficulty?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.track) qs.set('track', params.track);
    if (params?.difficulty) qs.set('difficulty', params.difficulty);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<ProblemSummary[]>(`/problems${suffix}`);
  },
  getProblem: (id: string) => request<ProblemDetail>(`/problems/${id}`),
  getReviewPresets: () => request<ReviewPreset[]>('/review-presets'),

  // Interviews
  createInterview: (payload: { problem_id: string; persona: string; language: string }) =>
    request<InterviewSession>('/interviews', { method: 'POST', body: JSON.stringify(payload) }),
  listInterviews: () => request<InterviewSummary[]>('/interviews'),
  getInterview: (id: string) => request<InterviewSession>(`/interviews/${id}`),
  syncCode: (id: string, code: string, language?: string, duration_seconds?: number) =>
    request<{ status: string }>(`/interviews/${id}/code`, {
      method: 'POST',
      body: JSON.stringify({ code, language, duration_seconds }),
    }),
  requestHint: (id: string) =>
    request<{ hint: string; hints_used: number; hints_remaining: number; message_id: string }>(
      `/interviews/${id}/hint`,
      { method: 'POST' }
    ),
  endInterview: (id: string) => request<InterviewSession>(`/interviews/${id}/end`, { method: 'POST' }),
  exportDebriefUrl: async (id: string): Promise<string> => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/interviews/${id}/export`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Export failed');
    return res.text();
  },

  // Code Execution
  executeCode: (payload: { code: string; language: string; problem_id?: string; session_id?: string }) =>
    request<ExecuteCodeResponse>('/execute', { method: 'POST', body: JSON.stringify(payload) }),

  // Reviews
  listReviews: () => request<CodeReviewRecord[]>('/reviews'),

  // Analytics & Ops
  getDashboard: () => request<DashboardAnalytics>('/analytics/dashboard'),
  getSystemStatus: () => request<SystemStatus>('/system/status'),
};

export interface ReviewStreamHandlers {
  onStage: (data: { stage: string; label: string; progress: number }) => void;
  onMetrics: (data: {
    quality_score: number;
    time_complexity: string;
    space_complexity: string;
    total_findings: number;
  }) => void;
  onFinding: (finding: ReviewFinding) => void;
  onRefactorChunk: (delta: string) => void;
  onComplete: (review: CodeReviewRecord) => void;
  onError: (message: string) => void;
}

export async function streamCodeReviewSSE(
  payload: {
    title: string;
    language: string;
    code: string;
    provider?: string;
    api_key?: string;
  },
  handlers: ReviewStreamHandlers,
  signal?: AbortSignal
): Promise<void> {
  const token = getToken();
  const res = await fetch(`${API_BASE}/reviews/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok || !res.body) {
    handlers.onError(`Stream failed (HTTP ${res.status})`);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() || '';

    for (const block of blocks) {
      let eventType = 'message';
      let dataStr = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) eventType = line.slice(6).trim();
        else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      try {
        const parsed = JSON.parse(dataStr);
        if (eventType === 'stage') handlers.onStage(parsed);
        else if (eventType === 'metrics') handlers.onMetrics(parsed);
        else if (eventType === 'finding') handlers.onFinding(parsed);
        else if (eventType === 'refactor_chunk') handlers.onRefactorChunk(parsed.delta || '');
        else if (eventType === 'complete') handlers.onComplete(parsed.review);
      } catch {
        // ignore malformed chunk
      }
    }
  }
}

export function buildInterviewWsUrl(sessionId: string): string {
  const token = getToken() || '';
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${window.location.host}/ws/interview/${sessionId}?token=${encodeURIComponent(token)}`;
}
