import React, { useEffect } from 'react';
import {
  Activity,
  Cpu,
  Database,
  KeyRound,
  RefreshCw,
  Server,
  Volume2,
  Workflow,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const SystemOpsPage: React.FC = () => {
  const { systemStatus, refreshSystemStatus, aiSettings, updateAISettings, showToast } =
    useAppStore();

  useEffect(() => {
    refreshSystemStatus();
    const timer = window.setInterval(refreshSystemStatus, 5000);
    return () => window.clearInterval(timer);
  }, [refreshSystemStatus]);

  const services = [
    {
      name: 'Relational Database',
      icon: Database,
      status: systemStatus?.services.database.status || 'checking',
      engine: systemStatus?.services.database.engine || 'sqlalchemy-async',
      note: 'SQLAlchemy 2.0 Async + Alembic schema migrations',
    },
    {
      name: 'Cache & Rate Limiter',
      icon: Server,
      status: systemStatus?.services.cache.status || 'checking',
      engine: systemStatus?.services.cache.engine || 'memory',
      note: 'Redis sliding-window RL with local TTL fallback',
    },
    {
      name: 'Background Job Queue',
      icon: Workflow,
      status: systemStatus?.services.worker.status || 'checking',
      engine: systemStatus?.services.worker.engine || 'fastapi_asyncio',
      note: 'Celery distributed workers + in-process fallback',
    },
    {
      name: 'AI Coaching Engine',
      icon: Cpu,
      status: systemStatus?.services.ai_engine.status || 'smart_local_mode',
      engine: systemStatus?.services.ai_engine.active_provider || 'local_coach',
      note: 'Multi-provider adapter (OpenAI / Gemini / AST Local)',
    },
  ];

  const m = systemStatus?.metrics;

  return (
    <div className="p-6 lg:p-8 max-w-[1440px] mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">System Ops, Telemetry &amp; AI Settings</h1>
          <p className="text-sm text-slate-400 mt-1">
            Live backend health checks, Prometheus counters, and optional BYO LLM configuration.
          </p>
        </div>
        <button
          onClick={() => {
            refreshSystemStatus();
            showToast('Telemetry refreshed', 'info');
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 transition"
        >
          <RefreshCw className="h-3.5 w-3.5 text-cyan-400" /> Refresh
        </button>
      </div>

      {/* Infrastructure Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {services.map((s) => {
          const good = s.status === 'healthy' || s.status === 'celery_ready' || s.status === 'live_llm';
          return (
            <div key={s.name} className="glass-panel rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between">
                <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-cyan-400">
                  <s.icon className="h-4 w-4" />
                </div>
                <span
                  className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border ${
                    good
                      ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25'
                      : 'text-amber-300 bg-amber-500/10 border-amber-500/25'
                  }`}
                >
                  {s.status.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="text-sm font-semibold text-white pt-1">{s.name}</div>
              <div className="text-xs font-mono text-cyan-300">{s.engine}</div>
              <div className="text-[11px] text-slate-400">{s.note}</div>
            </div>
          );
        })}
      </div>

      {/* Live Prometheus Metrics */}
      <div className="glass-panel rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Activity className="h-4 w-4 text-cyan-400" />
            Live Prometheus Metrics Registry
          </h2>
          <a
            href="/metrics"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-mono text-cyan-400 hover:text-cyan-300 underline"
          >
            View raw /metrics
          </a>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          {[
            ['HTTP Requests', m?.http_requests_total ?? 0],
            ['Active WebSockets', m?.active_ws_connections ?? 0],
            ['AI Stream Tokens', m?.ai_stream_tokens_total ?? 0],
            ['Code Executions', m?.code_executions_total ?? 0],
            ['Code Reviews', m?.code_reviews_total ?? 0],
            ['Interviews Started', m?.interview_sessions_total ?? 0],
            ['Cache Hits', m?.cache_hits ?? 0],
            ['Cache Misses', m?.cache_misses ?? 0],
          ].map(([label, val]) => (
            <div key={String(label)} className="rounded-xl bg-slate-950/80 border border-slate-800/80 p-3.5">
              <div className="text-[10px] text-slate-500 uppercase">{label}</div>
              <div className="text-xl font-bold text-white mt-1">{val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* AI Provider & Voice Preferences */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-cyan-400" />
            AI Provider Configuration (Optional BYO Key)
          </h2>
          <p className="text-xs text-slate-400">
            By default, CodePulse runs the zero-key <strong className="text-cyan-300">Smart Local AST &amp; Interview Coach</strong>.
            Optionally select OpenAI or Gemini and supply a session key to stream live frontier LLM responses.
          </p>
          <div className="space-y-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Active Provider Mode</label>
              <select
                value={aiSettings.provider}
                onChange={(e) =>
                  updateAISettings({ provider: e.target.value as typeof aiSettings.provider })
                }
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/60"
              >
                <option value="auto">Auto (Server .env or Smart Local)</option>
                <option value="local_coach">Smart Local AST Coach (Zero-Key)</option>
                <option value="openai">OpenAI (GPT-4o-mini)</option>
                <option value="gemini">Google Gemini (2.0 Flash)</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Session API Key (stored only in your browser)</label>
              <input
                type="password"
                value={aiSettings.apiKey}
                onChange={(e) => updateAISettings({ apiKey: e.target.value })}
                placeholder="sk-... or AIza..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-cyan-500/60"
              />
            </div>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Volume2 className="h-4 w-4 text-cyan-400" />
            Voice Coach Audio Settings
          </h2>
          <label className="flex items-center justify-between rounded-xl bg-slate-950/70 border border-slate-800 p-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-white">Auto-Speak AI Interviewer Replies</div>
              <div className="text-xs text-slate-400 mt-0.5">Reads streamed turns aloud via Web SpeechSynthesis</div>
            </div>
            <input
              type="checkbox"
              checked={aiSettings.voiceAutoSpeak}
              onChange={(e) => updateAISettings({ voiceAutoSpeak: e.target.checked })}
              className="h-4 w-4 accent-cyan-400"
            />
          </label>
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">Speaking Rate</span>
              <span className="font-mono text-cyan-300">{aiSettings.voiceRate.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min="0.8"
              max="1.35"
              step="0.05"
              value={aiSettings.voiceRate}
              onChange={(e) => updateAISettings({ voiceRate: parseFloat(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
