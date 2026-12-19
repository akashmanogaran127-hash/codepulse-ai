export interface User {
  id: string;
  email: string;
  full_name: string;
  role: string;
  target_role: string;
  xp_points: number;
  streak_days: number;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface ProblemSummary {
  id: string;
  slug: string;
  title: string;
  track: string;
  difficulty: 'Easy' | 'Medium' | 'Hard' | string;
  acceptance_rate: number;
  estimated_minutes: number;
  tags: string[];
  companies: string[];
  expected_time_complexity: string;
  expected_space_complexity: string;
}

export interface ProblemDetail extends ProblemSummary {
  description: string;
  constraints: string[];
  examples: Array<{ input: string; output: string; explanation?: string }>;
  hints: string[];
  starter_code: Record<string, string>;
  entry_function: string;
}

export interface InterviewMessage {
  id: string;
  role: 'interviewer' | 'candidate' | 'system' | string;
  content: string;
  is_voice: boolean;
  signal_tag?: string | null;
  created_at: string;
}

export interface RubricScores {
  clarity: number;
  correctness: number;
  optimization: number;
  edge_cases: number;
  communication: number;
  [key: string]: number;
}

export interface DebriefReport {
  verdict: string;
  level_signal: string;
  overall_score: number;
  tests_summary?: string;
  hints_used?: number;
  turns_completed?: number;
  target_complexity?: { time: string; space: string };
  strengths: string[];
  growth_areas: string[];
  next_steps: string[];
  generated_at?: string;
}

export interface InterviewSession {
  id: string;
  problem_id: string;
  status: string;
  persona: string;
  language: string;
  ai_provider: string;
  code_snapshot: string;
  phase: string;
  hints_used: number;
  tests_passed: number;
  tests_total: number;
  duration_seconds: number;
  overall_score: number | null;
  rubric_scores: RubricScores;
  debrief_report: DebriefReport | null;
  report_job_status: string;
  started_at: string;
  ended_at: string | null;
  messages: InterviewMessage[];
  problem: ProblemDetail | null;
}

export interface InterviewSummary {
  id: string;
  problem_id: string;
  problem_title: string;
  problem_difficulty: string;
  problem_track: string;
  status: string;
  persona: string;
  language: string;
  hints_used: number;
  tests_passed: number;
  tests_total: number;
  duration_seconds: number;
  overall_score: number | null;
  rubric_scores: RubricScores;
  report_job_status: string;
  started_at: string;
  ended_at: string | null;
}

export interface TestCaseResult {
  index: number;
  input_preview: string;
  expected: string;
  actual: string;
  passed: boolean;
  runtime_ms: number;
  error?: string | null;
}

export interface ExecuteCodeResponse {
  status: string;
  language: string;
  passed_count: number;
  total_count: number;
  runtime_ms: number;
  stdout: string;
  stderr: string;
  results: TestCaseResult[];
}

export interface ReviewFinding {
  id: string;
  line: number;
  severity: 'critical' | 'security' | 'warning' | 'performance' | 'style' | 'info' | string;
  category: string;
  title: string;
  explanation: string;
  suggestion: string;
  code_snippet?: string;
}

export interface CodeReviewRecord {
  id: string;
  title: string;
  language: string;
  original_code: string;
  refactored_code: string;
  summary: string;
  quality_score: number;
  time_complexity: string;
  space_complexity: string;
  findings: ReviewFinding[];
  provider: string;
  created_at: string;
}

export interface ReviewPreset {
  id: string;
  title: string;
  language: string;
  description: string;
  code: string;
}

export interface DashboardAnalytics {
  readiness_score: number;
  total_interviews: number;
  completed_interviews: number;
  total_reviews: number;
  avg_review_score: number;
  tests_pass_rate: number;
  xp_points: number;
  streak_days: number;
  radar_metrics: Array<{ skill: string; score: number; benchmark: number }>;
  score_trend: Array<{ date: string; score: number; title: string }>;
  track_breakdown: Array<{ track: string; sessions: number }>;
  recent_sessions: InterviewSummary[];
  recent_reviews: CodeReviewRecord[];
}

export interface SystemStatus {
  app_name: string;
  version: string;
  environment: string;
  services: {
    database: { status: string; engine: string };
    cache: { status: string; engine: string };
    worker: { status: string; engine: string };
    ai_engine: {
      status: string;
      active_provider: string;
      configured_providers: Record<string, boolean>;
    };
  };
  metrics: {
    http_requests_total: number;
    active_ws_connections: number;
    ai_stream_tokens_total: number;
    code_executions_total: number;
    code_reviews_total: number;
    interview_sessions_total: number;
    cache_hits: number;
    cache_misses: number;
  };
}

export type AppView = 'dashboard' | 'problems' | 'interview' | 'review' | 'history' | 'settings';
