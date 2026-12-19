import React, { useEffect, useState } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from 'recharts';
import { Award, CheckCircle2, Download, Lightbulb, Target, TrendingUp } from 'lucide-react';
import { RichText } from '../components/RichText';
import { api } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import type { InterviewSession, InterviewSummary } from '../types';

export const HistoryPage: React.FC = () => {
  const { selectedDebriefId, showToast } = useAppStore();
  const [sessions, setSessions] = useState<InterviewSummary[]>([]);
  const [detail, setDetail] = useState<InterviewSession | null>(null);

  useEffect(() => {
    api.listInterviews().then((list) => {
      setSessions(list);
      const targetId = selectedDebriefId || list[0]?.id;
      if (targetId) {
        api.getInterview(targetId).then(setDetail).catch(() => {});
      }
    });
  }, [selectedDebriefId]);

  const selectSession = (id: string) => {
    api.getInterview(id).then(setDetail).catch(() => {});
  };

  const handleExport = async () => {
    if (!detail) return;
    try {
      const md = await api.exportDebriefUrl(detail.id);
      const blob = new Blob([md], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `codepulse-debrief-${detail.id.slice(0, 8)}.md`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Markdown debrief exported!', 'success');
    } catch {
      showToast('Export failed', 'error');
    }
  };

  const radarData = detail
    ? Object.entries(detail.rubric_scores || {}).map(([k, v]) => ({
        skill: k.replace('_', ' ').toUpperCase(),
        score: Number(v),
      }))
    : [];

  return (
    <div className="p-6 lg:p-8 max-w-[1440px] mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white tracking-tight">Interview Debriefs &amp; History</h1>
        <p className="text-sm text-slate-400 mt-1">Structured hiring-committee scorecards, rubric radars, and transcript replays.</p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Session List */}
        <div className="lg:col-span-4 glass-panel rounded-2xl p-3 space-y-1.5 max-h-[75vh] overflow-y-auto">
          {sessions.length === 0 && (
            <div className="text-sm text-slate-500 text-center py-8">No interview sessions recorded yet.</div>
          )}
          {sessions.map((s) => {
            const active = detail?.id === s.id;
            return (
              <button
                key={s.id}
                onClick={() => selectSession(s.id)}
                className={`w-full text-left p-3.5 rounded-xl border transition ${
                  active
                    ? 'bg-cyan-500/10 border-cyan-500/35'
                    : 'bg-slate-900/40 border-transparent hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white truncate">{s.problem_title || s.problem_id}</span>
                  <span className="text-sm font-mono font-bold text-cyan-300">
                    {s.overall_score != null ? s.overall_score.toFixed(0) : 'LIVE'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-2">
                  <span>{s.problem_difficulty}</span>
                  <span>·</span>
                  <span>{s.tests_passed}/{s.tests_total} tests</span>
                  <span>·</span>
                  <span className="capitalize">{s.status}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Debrief Detail */}
        <div className="lg:col-span-8 space-y-5">
          {!detail ? (
            <div className="glass-panel rounded-2xl p-12 text-center text-slate-500">
              Select a session on the left to inspect the full debrief report.
            </div>
          ) : (
            <>
              <div className="glass-panel rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-0.5 rounded-md mb-2">
                    <Award className="h-3.5 w-3.5" />
                    {detail.debrief_report?.verdict || 'In Progress'} · {detail.debrief_report?.level_signal || 'Active'}
                  </div>
                  <h2 className="text-xl font-bold text-white">{detail.problem?.title || detail.problem_id}</h2>
                  <p className="text-xs text-slate-400 mt-1 font-mono">
                    Score: {detail.overall_score ?? '—'}/100 · Tests: {detail.tests_passed}/{detail.tests_total} · Hints: {detail.hints_used} · Job: {detail.report_job_status}
                  </p>
                </div>
                <button
                  onClick={handleExport}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-4 py-2 text-xs font-semibold text-white transition shrink-0"
                >
                  <Download className="h-4 w-4 text-cyan-400" /> Export Markdown
                </button>
              </div>

              <div className="grid md:grid-cols-2 gap-5">
                <div className="glass-panel rounded-2xl p-5">
                  <h3 className="text-sm font-semibold text-white mb-2">Session Rubric Breakdown</h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart data={radarData}>
                        <PolarGrid stroke="rgba(148,163,184,0.14)" />
                        <PolarAngleAxis dataKey="skill" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                        <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                        <Radar dataKey="score" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.3} strokeWidth={2} />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="glass-panel rounded-2xl p-5 space-y-4">
                  <div>
                    <h4 className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5 mb-2">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Key Strengths
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {(detail.debrief_report?.strengths || ['Complete the session to unlock full strengths.']).map((s, i) => (
                        <li key={i}>• {s}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-amber-400 flex items-center gap-1.5 mb-2">
                      <TrendingUp className="h-3.5 w-3.5" /> Growth Areas
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {(detail.debrief_report?.growth_areas || ['Keep explaining tradeoffs aloud.']).map((g, i) => (
                        <li key={i}>• {g}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-cyan-400 flex items-center gap-1.5 mb-2">
                      <Target className="h-3.5 w-3.5" /> Recommended Next Steps
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {(detail.debrief_report?.next_steps || []).map((n, i) => (
                        <li key={i}>• {n}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="glass-panel rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Lightbulb className="h-4 w-4 text-cyan-400" />
                  Transcript Replay ({detail.messages.length} turns)
                </h3>
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {detail.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl p-3 text-xs border ${
                        m.role === 'interviewer'
                          ? 'bg-slate-900/80 border-slate-800 text-slate-200'
                          : 'bg-cyan-500/10 border-cyan-500/20 text-white'
                      }`}
                    >
                      <div className="text-[10px] font-mono text-slate-400 mb-1 uppercase">
                        {m.role} {m.is_voice ? '· 🎙 voice' : ''}
                      </div>
                      <RichText text={m.content} />
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
