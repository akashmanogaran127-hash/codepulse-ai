import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Code2,
  Cpu,
  Mic,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAppStore } from '../store/useAppStore';

export const AuthScreen: React.FC = () => {
  const applyAuth = useAppStore((s) => s.applyAuth);
  const showToast = useAppStore((s) => s.showToast);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [targetRole, setTargetRole] = useState('Senior Full-Stack Engineer');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleDemo = async () => {
    setLoading(true);
    setError('');
    try {
      const tokens = await api.demoLogin();
      applyAuth(tokens);
      showToast('Welcome to CodePulse AI! Demo workspace loaded.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach backend API');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const tokens =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register({ email, full_name: fullName, password, target_role: targetRole });
      applyAuth(tokens);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const features = [
    { icon: Mic, title: 'Real-Time Voice Streaming', desc: 'WebSocket AI interviewer with live mic waveform, STT & TTS.' },
    { icon: Code2, title: 'Sandboxed Monaco IDE', desc: 'Execute Python & JS tests live with Big-O & rubric telemetry.' },
    { icon: ShieldCheck, title: 'SSE Code Review Lab', desc: 'AST security scans, SQLi/XSS detection & Monaco Diff refactors.' },
    { icon: Activity, title: 'Enterprise Backend Ops', desc: 'FastAPI, JWT rotation, Redis, Celery, Alembic & Prometheus.' },
  ];

  return (
    <div className="min-h-screen studio-grid-bg flex items-center justify-center p-4 lg:p-8">
      <div className="w-full max-w-6xl grid lg:grid-cols-12 gap-8 items-center">
        {/* Left Hero */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="lg:col-span-7 space-y-6"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-medium text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" />
            Production Full-Stack Studio · FastAPI + React + WebSockets
          </div>

          <h1 className="text-4xl lg:text-6xl font-extrabold tracking-tight leading-[1.08] text-white">
            Master technical interviews with a{' '}
            <span className="bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-400 bg-clip-text text-transparent">
              real-time AI coach
            </span>
          </h1>

          <p className="text-slate-400 text-lg max-w-xl leading-relaxed">
            Practice live voice coding interviews, run unit tests inside a sandboxed IDE, stream
            line-level PR security reviews, and inspect production observability metrics in one studio.
          </p>

          <div className="grid sm:grid-cols-2 gap-3.5 pt-2">
            {features.map((f) => (
              <div key={f.title} className="glass-panel rounded-xl p-4 flex items-start gap-3">
                <div className="rounded-lg bg-cyan-500/10 p-2 text-cyan-400 border border-cyan-500/20">
                  <f.icon className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">{f.title}</h3>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 text-[11px] font-mono text-slate-400">
            {['FastAPI Async', 'SQLAlchemy 2.0', 'Alembic', 'JWT Rotation', 'Redis Cache', 'Celery Workers', 'Prometheus', 'Docker CI/CD'].map(
              (tag) => (
                <span key={tag} className="rounded-md bg-slate-900/90 border border-slate-800 px-2.5 py-1">
                  {tag}
                </span>
              )
            )}
          </div>
        </motion.div>

        {/* Right Auth Card */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08 }}
          className="lg:col-span-5"
        >
          <div className="glass-panel rounded-2xl p-6 sm:p-8 shadow-2xl shadow-black/50">
            <div className="flex items-center gap-3 mb-6">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-600 flex items-center justify-center shadow-glow">
                <Cpu className="h-5 w-5 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white leading-tight">CodePulse AI</h2>
                <p className="text-xs text-slate-400">Interview &amp; Code Review Studio</p>
              </div>
            </div>

            <button
              onClick={handleDemo}
              disabled={loading}
              className="w-full group mb-5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-semibold py-3 px-4 text-sm flex items-center justify-center gap-2 transition shadow-indigoGlow disabled:opacity-60"
            >
              <Zap className="h-4 w-4" />
              Try Demo Workspace (Sample Data)
              <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
            </button>

            <div className="relative my-5 flex items-center">
              <div className="flex-grow border-t border-slate-800" />
              <span className="mx-3 text-[11px] uppercase tracking-wider text-slate-500">or use account</span>
              <div className="flex-grow border-t border-slate-800" />
            </div>

            <div className="flex rounded-lg bg-slate-900/90 p-1 mb-4 border border-slate-800">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium transition ${
                  mode === 'login' ? 'bg-slate-800 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium transition ${
                  mode === 'register' ? 'bg-slate-800 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Full Name</label>
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full rounded-lg bg-slate-950/90 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/70"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Target Role</label>
                    <input
                      value={targetRole}
                      onChange={(e) => setTargetRole(e.target.value)}
                      className="w-full rounded-lg bg-slate-950/90 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/70"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="text-xs text-slate-400 block mb-1">Email</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full rounded-lg bg-slate-950/90 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/70"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Password</label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg bg-slate-950/90 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/70"
                />
              </div>

              {error && (
                <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 py-2.5 text-sm font-medium text-white transition disabled:opacity-60"
              >
                {loading ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Studio Account'}
              </button>
            </form>

            <p className="text-[11px] text-slate-500 mt-4 text-center">
              Zero API key required — Smart Local AST &amp; Interview Coach active by default.
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
