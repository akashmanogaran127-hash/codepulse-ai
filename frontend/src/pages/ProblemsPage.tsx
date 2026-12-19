import React, { useEffect, useState } from 'react';
import { Building2, Clock, Play, Search, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import type { ProblemSummary } from '../types';

const PERSONAS = [
  { id: 'staff_engineer', label: 'Alex · Staff Engineer', desc: 'Balanced tradeoffs & architecture' },
  { id: 'supportive_mentor', label: 'Maya · Mentor Coach', desc: 'Guided hints & warm pacing' },
  { id: 'faang_bar_raiser', label: 'Jordan · Bar Raiser', desc: 'Deep scale & invariant probing' },
];

export const ProblemsPage: React.FC = () => {
  const launchInterview = useAppStore((s) => s.launchInterview);
  const [problems, setProblems] = useState<ProblemSummary[]>([]);
  const [track, setTrack] = useState('All');
  const [difficulty, setDifficulty] = useState('All');
  const [search, setSearch] = useState('');
  const [persona, setPersona] = useState('staff_engineer');
  const [language, setLanguage] = useState('python');

  useEffect(() => {
    api.listProblems({ track, difficulty, search }).then(setProblems).catch(() => {});
  }, [track, difficulty, search]);

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Interview Problem Bank</h1>
          <p className="text-sm text-slate-400 mt-1">Pick your AI interviewer persona, coding language, and launch a live session.</p>
        </div>

        {/* Persona & Language Picker */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-1.5">
            <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
            <select
              value={persona}
              onChange={(e) => setPersona(e.target.value)}
              className="bg-transparent text-xs font-medium text-slate-100 focus:outline-none"
            >
              {PERSONAS.map((p) => (
                <option key={p.id} value={p.id} className="bg-slate-900">
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex rounded-xl bg-slate-900/90 border border-slate-800 p-1 text-xs">
            {(['python', 'javascript', 'typescript'] as const).map((lang) => (
              <button
                key={lang}
                onClick={() => setLanguage(lang)}
                className={`px-2.5 py-1 rounded-lg capitalize font-medium transition ${
                  language === lang ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
                }`}
              >
                {lang === 'javascript' ? 'JS' : lang === 'typescript' ? 'TS' : 'Python'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-panel rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, tag, or company (e.g. Redis, Stripe, Hash Map)..."
            className="w-full rounded-xl bg-slate-950/80 border border-slate-800 pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/60"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {['All', 'Algorithms', 'Backend API', 'System Design', 'Frontend React'].map((t) => (
            <button
              key={t}
              onClick={() => setTrack(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                track === t
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
                  : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="rounded-lg bg-slate-900/80 border border-slate-800 px-3 py-1.5 text-xs text-slate-200 focus:outline-none"
          >
            <option value="All">All Levels</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>
        </div>
      </div>

      {/* Problem Grid */}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {problems.map((p) => (
          <div key={p.id} className="glass-panel glass-panel-hover rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-[11px] font-medium text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded-md">
                  {p.track}
                </span>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                    p.difficulty === 'Easy'
                      ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25'
                      : p.difficulty === 'Hard'
                      ? 'text-rose-300 bg-rose-500/10 border-rose-500/25'
                      : 'text-amber-300 bg-amber-500/10 border-amber-500/25'
                  }`}
                >
                  {p.difficulty}
                </span>
              </div>

              <h3 className="text-base font-bold text-white">{p.title}</h3>

              <div className="flex flex-wrap gap-1.5 mt-3">
                {p.tags.map((tag) => (
                  <span key={tag} className="text-[10px] font-mono text-slate-300 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                    {tag}
                  </span>
                ))}
              </div>

              <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-4">
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" /> {p.estimated_minutes}m
                </span>
                <span className="font-mono text-cyan-400/90">{p.expected_time_complexity}</span>
                <span className="flex items-center gap-1 truncate">
                  <Building2 className="h-3.5 w-3.5 shrink-0" />
                  {p.companies.slice(0, 2).join(', ')}
                </span>
              </div>
            </div>

            <button
              onClick={() => launchInterview(p.id, persona, language)}
              className="mt-5 w-full rounded-xl bg-slate-800/90 hover:bg-gradient-to-r hover:from-cyan-500 hover:to-indigo-600 border border-slate-700 hover:border-transparent py-2.5 text-xs font-semibold text-white flex items-center justify-center gap-2 transition"
            >
              <Play className="h-3.5 w-3.5" />
              Launch Live Interview
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
