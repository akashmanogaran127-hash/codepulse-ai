import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  Code2,
  Flame,
  Mic,
  Play,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import type { DashboardAnalytics } from '../types';

export const DashboardPage: React.FC = () => {
  const { user, setView, launchInterview, openDebrief } = useAppStore();
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getDashboard()
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="p-8 space-y-6 animate-pulse">
        <div className="h-28 rounded-2xl bg-slate-900/70" />
        <div className="grid md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-900/70" />
          ))}
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="h-80 rounded-2xl bg-slate-900/70" />
          <div className="h-80 rounded-2xl bg-slate-900/70" />
        </div>
      </div>
    );
  }

  const kpis = [
    {
      label: 'Readiness Score',
      value: `${data.readiness_score}%`,
      sub: data.readiness_score >= 80 ? 'Strong Hire trajectory' : 'Building momentum',
      icon: Award,
      accent: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
    },
    {
      label: 'Interviews Completed',
      value: `${data.completed_interviews}`,
      sub: `${data.total_interviews} total studio sessions`,
      icon: Mic,
      accent: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
    },
    {
      label: 'Test Pass Rate',
      value: `${data.tests_pass_rate}%`,
      sub: 'Across sandboxed runs',
      icon: CheckCircle2,
      accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    },
    {
      label: 'Code Review Quality',
      value: data.total_reviews ? `${data.avg_review_score}` : '—',
      sub: `${data.total_reviews} PR scans archived`,
      icon: ShieldCheck,
      accent: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    },
  ];

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-[1440px] mx-auto">
      {/* Hero Banner */}
      <div className="glass-panel rounded-2xl p-6 lg:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5 relative overflow-hidden">
        <div className="absolute -right-12 -top-12 h-56 w-56 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />
        <div className="space-y-1.5 relative">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" />
            Command Center · {user?.target_role}
          </div>
          <h1 className="text-2xl lg:text-3xl font-bold text-white tracking-tight">
            Ready to level up, {user?.full_name.split(' ')[0]}?
          </h1>
          <p className="text-sm text-slate-400 max-w-2xl">
            Jump straight into a live voice-enabled interview simulation or stream an AST security
            and complexity review on your latest pull request.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 relative shrink-0">
          <button
            onClick={() => launchInterview('rate-limiter-sliding-window', 'staff_engineer', 'python')}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white text-sm font-semibold px-4 py-2.5 shadow-glow transition"
          >
            <Play className="h-4 w-4" />
            Start Live Interview
          </button>
          <button
            onClick={() => setView('review')}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-100 text-sm font-medium px-4 py-2.5 transition"
          >
            <ShieldCheck className="h-4 w-4 text-cyan-400" />
            Open Review Lab
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <div key={k.label} className="glass-panel glass-panel-hover rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-slate-400">{k.label}</span>
              <div className={`p-2 rounded-lg border ${k.accent}`}>
                <k.icon className="h-4 w-4" />
              </div>
            </div>
            <div className="text-3xl font-bold text-white tracking-tight font-mono">{k.value}</div>
            <div className="text-xs text-slate-500 mt-1">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-cyan-400" />
                Interview Performance Trend
              </h2>
              <p className="text-xs text-slate-400">Overall rubric score progression across completed sessions</p>
            </div>
            <span className="text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
              <Flame className="h-3 w-3 inline mr-1" />
              {data.streak_days}d streak
            </span>
          </div>
          <div className="h-64">
            {data.score_trend.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                Complete your first interview to plot your real score trend.
              </div>
            ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.score_trend}>
                <defs>
                  <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#1e293b',
                    borderRadius: 12,
                    fontSize: 12,
                    color: '#f8fafc',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke="#22d3ee"
                  strokeWidth={2.5}
                  fill="url(#scoreFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 glass-panel rounded-2xl p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-white">Engineering Rubric Radar</h2>
            <p className="text-xs text-slate-400">Your scores vs. Staff-level hiring benchmark (80)</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={data.radar_metrics}>
                <PolarGrid stroke="rgba(148,163,184,0.14)" />
                <PolarAngleAxis dataKey="skill" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                <Radar
                  name="Benchmark"
                  dataKey="benchmark"
                  stroke="#6366f1"
                  strokeDasharray="4 4"
                  fill="#6366f1"
                  fillOpacity={0.08}
                />
                <Radar
                  name="You"
                  dataKey="score"
                  stroke="#22d3ee"
                  strokeWidth={2}
                  fill="#22d3ee"
                  fillOpacity={0.28}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#1e293b',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Split: Recent Sessions & Quick Tracks */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-white">Recent Interview Sessions</h2>
            <button onClick={() => setView('history')} className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1">
              View all <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-800/70">
            {data.recent_sessions.length === 0 && (
              <p className="text-sm text-slate-400 py-6 text-center">No sessions yet — launch your first mock interview!</p>
            )}
            {data.recent_sessions.map((s) => (
              <button
                key={s.id}
                onClick={() => openDebrief(s.id)}
                className="w-full py-3 flex items-center justify-between gap-4 hover:bg-slate-800/30 rounded-lg px-2 transition text-left"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-100 truncate">{s.problem_title || s.problem_id}</div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                    <span>{s.problem_track}</span>
                    <span>·</span>
                    <span className="font-mono">{s.tests_passed}/{s.tests_total} tests</span>
                    <span>·</span>
                    <span className="capitalize">{s.language}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-md font-medium border ${
                      s.problem_difficulty === 'Easy'
                        ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25'
                        : s.problem_difficulty === 'Hard'
                        ? 'text-rose-300 bg-rose-500/10 border-rose-500/25'
                        : 'text-amber-300 bg-amber-500/10 border-amber-500/25'
                    }`}
                  >
                    {s.problem_difficulty || 'Medium'}
                  </span>
                  <div className="text-sm font-mono font-bold text-cyan-300 w-12 text-right">
                    {s.overall_score != null ? s.overall_score.toFixed(0) : '—'}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 glass-panel rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white mb-1">Quick-Launch Practice Tracks</h2>
            <p className="text-xs text-slate-400 mb-4">Curated problems modeled on real FAANG &amp; high-growth interviews</p>
            <div className="space-y-2.5">
              {[
                { id: 'two-sum-stream', title: 'Warmup: Two Sum Lookup', track: 'Algorithms · Easy', color: 'from-emerald-500/15 to-transparent border-emerald-500/25' },
                { id: 'rate-limiter-sliding-window', title: 'Sliding-Window Rate Limiter', track: 'Backend API · Medium', color: 'from-cyan-500/15 to-transparent border-cyan-500/25' },
                { id: 'lru-cache-ops', title: 'Distributed-Ready LRU Cache', track: 'System Design · Hard', color: 'from-indigo-500/15 to-transparent border-indigo-500/25' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => launchInterview(t.id)}
                  className={`w-full rounded-xl p-3.5 bg-gradient-to-r ${t.color} border flex items-center justify-between hover:scale-[1.01] transition text-left`}
                >
                  <div>
                    <div className="text-sm font-semibold text-white">{t.title}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{t.track}</div>
                  </div>
                  <Code2 className="h-4 w-4 text-slate-300" />
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={() => setView('problems')}
            className="mt-4 w-full rounded-xl border border-slate-700/80 hover:border-cyan-500/40 py-2 text-xs font-medium text-slate-300 hover:text-white transition"
          >
            Browse Full Problem Bank →
          </button>
        </div>
      </div>
    </div>
  );
};
