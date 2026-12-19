import React, { useEffect, useRef, useState } from 'react';
import Editor, { DiffEditor } from '@monaco-editor/react';
import {
  AlertTriangle,
  Check,
  Columns,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { api, streamCodeReviewSSE } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import type { ReviewFinding, ReviewPreset } from '../types';

const SEVERITY_STYLES: Record<string, string> = {
  critical: 'text-rose-300 bg-rose-500/15 border-rose-500/35',
  security: 'text-rose-300 bg-rose-500/15 border-rose-500/35',
  warning: 'text-amber-300 bg-amber-500/15 border-amber-500/35',
  performance: 'text-indigo-300 bg-indigo-500/15 border-indigo-500/35',
  style: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/35',
  info: 'text-slate-300 bg-slate-800 border-slate-700',
};

export const CodeReviewLabPage: React.FC = () => {
  const { aiSettings, showToast } = useAppStore();
  const [presets, setPresets] = useState<ReviewPreset[]>([]);
  const [title, setTitle] = useState('FastAPI User Lookup & Auth Endpoint (Security PR)');
  const [language, setLanguage] = useState('python');
  const [code, setCode] = useState('');
  const [refactored, setRefactored] = useState('');
  const [viewMode, setViewMode] = useState<'edit' | 'diff'>('edit');
  const [findings, setFindings] = useState<ReviewFinding[]>([]);
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [streaming, setStreaming] = useState(false);
  const [stageLabel, setStageLabel] = useState('');
  const [progress, setProgress] = useState(0);
  const [metrics, setMetrics] = useState<{
    quality_score: number;
    time_complexity: string;
    space_complexity: string;
    total_findings: number;
  } | null>(null);
  const [summary, setSummary] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    api
      .getReviewPresets()
      .then((list) => {
        setPresets(list);
        if (list[0]) {
          setTitle(list[0].title);
          setLanguage(list[0].language);
          setCode(list[0].code);
        }
      })
      .catch(() => {});
  }, []);

  const loadPreset = (preset: ReviewPreset) => {
    setTitle(preset.title);
    setLanguage(preset.language);
    setCode(preset.code);
    setRefactored('');
    setFindings([]);
    setMetrics(null);
    setSummary('');
    setProgress(0);
    setViewMode('edit');
  };

  const runReview = async () => {
    if (!code.trim()) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setStreaming(true);
    setFindings([]);
    setRefactored('');
    setMetrics(null);
    setSummary('');
    setProgress(8);
    setStageLabel('Opening SSE review stream...');

    try {
      await streamCodeReviewSSE(
        {
          title,
          language,
          code,
          provider: aiSettings.provider,
          api_key: aiSettings.apiKey || undefined,
        },
        {
          onStage: (d) => {
            setStageLabel(d.label);
            setProgress(d.progress);
          },
          onMetrics: (m) => setMetrics(m),
          onFinding: (f) => setFindings((prev) => [...prev, f]),
          onRefactorChunk: (delta) => setRefactored((prev) => prev + delta),
          onComplete: (review) => {
            setProgress(100);
            setStageLabel('Review complete');
            setSummary(review.summary);
            setRefactored(review.refactored_code);
            setViewMode('diff');
            showToast(`Review complete! Quality score: ${review.quality_score}/100`, 'success');
          },
          onError: (msg) => showToast(msg, 'error'),
        },
        ctrl.signal
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        showToast('Streaming review failed', 'error');
      }
    } finally {
      setStreaming(false);
    }
  };

  const visibleFindings = findings.filter(
    (f) => severityFilter === 'all' || f.severity === severityFilter
  );

  return (
    <div className="h-full flex flex-col bg-[#060911] overflow-hidden">
      {/* Top Bar */}
      <header className="h-14 shrink-0 border-b border-slate-800/80 bg-[#080C15] px-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
            <ShieldCheck className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-white truncate">Streaming AI Code Review Lab</h1>
            <p className="text-[11px] text-slate-400 truncate">SSE AST Security · OWASP Scan · Monaco Diff Refactor</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:outline-none"
          >
            <option value="python">python</option>
            <option value="typescript">typescript</option>
            <option value="javascript">javascript</option>
          </select>

          <button
            onClick={() => setViewMode(viewMode === 'edit' ? 'diff' : 'edit')}
            disabled={!refactored}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs text-slate-200 disabled:opacity-40 transition"
          >
            <Columns className="h-3.5 w-3.5" />
            {viewMode === 'diff' ? 'Editor' : 'Diff View'}
          </button>

          <button
            onClick={runReview}
            disabled={streaming || !code.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 px-4 py-1.5 text-xs font-semibold text-white shadow-glow transition disabled:opacity-60"
          >
            {streaming ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {streaming ? 'Streaming...' : 'Run SSE Review'}
          </button>
        </div>
      </header>

      {/* Preset Bar */}
      <div className="px-5 py-2 border-b border-slate-800/70 bg-[#070B14] flex items-center gap-2 overflow-x-auto">
        <span className="text-[10px] uppercase tracking-wider text-slate-500 shrink-0 mr-1">Load PR Preset:</span>
        {presets.map((p) => (
          <button
            key={p.id}
            onClick={() => loadPreset(p)}
            className={`shrink-0 text-xs px-3 py-1 rounded-full border transition ${
              title === p.title
                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            {p.title.split('(')[0].trim()}
          </button>
        ))}
      </div>

      {/* Streaming Progress Bar */}
      {(streaming || progress > 0) && (
        <div className="px-5 py-2 border-b border-slate-800/70 bg-slate-950/70 flex items-center gap-4">
          <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-indigo-500 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="text-[11px] font-mono text-cyan-300 shrink-0">{stageLabel} ({progress}%)</span>
        </div>
      )}

      {/* Workspace Grid */}
      <div className="flex-1 min-h-0 grid lg:grid-cols-12 overflow-hidden">
        {/* LEFT: Code Editor / Diff Editor */}
        <section className="lg:col-span-7 flex flex-col border-r border-slate-800/80 min-h-[420px] h-full overflow-hidden">
          {viewMode === 'diff' && refactored ? (
            <div className="flex-1 min-h-[400px] h-full flex flex-col">
              <div className="px-4 py-1.5 shrink-0 bg-[#0A101D] border-b border-slate-800/70 flex items-center justify-between text-[11px] font-mono">
                <span className="text-slate-400">Original vs. AI Refactored Diff</span>
                <button
                  onClick={() => {
                    setCode(refactored);
                    setViewMode('edit');
                    showToast('Applied refactored code to editor!', 'success');
                  }}
                  className="text-emerald-300 hover:text-emerald-200 flex items-center gap-1"
                >
                  <Check className="h-3.5 w-3.5" /> Apply Refactor
                </button>
              </div>
              <div className="flex-1 min-h-[360px] h-full relative">
                <DiffEditor
                  height="100%"
                  width="100%"
                  language={language}
                  original={code}
                  modified={refactored}
                  theme="vs-dark"
                  options={{
                    readOnly: true,
                    fontSize: 12.5,
                    fontFamily: "'JetBrains Mono', monospace",
                    minimap: { enabled: false },
                    renderSideBySide: true,
                    automaticLayout: true,
                    scrollBeyondLastLine: false,
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-[400px] h-full relative">
              <Editor
                height="100%"
                width="100%"
                language={language}
                value={code}
                onChange={(v) => setCode(v ?? '')}
                theme="vs-dark"
                options={{
                  fontSize: 13.5,
                  fontFamily: "'JetBrains Mono', monospace",
                  minimap: { enabled: false },
                  padding: { top: 14 },
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                }}
              />
            </div>
          )}
        </section>

        {/* RIGHT: Findings & Quality Metrics */}
        <section className="lg:col-span-5 flex flex-col min-h-0 h-full overflow-hidden bg-[#080D18]">
          {metrics && (
            <div className="p-4 border-b border-slate-800/80 grid grid-cols-3 gap-3 bg-slate-950/40">
              <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 text-center">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Quality</div>
                <div
                  className={`text-2xl font-bold font-mono mt-0.5 ${
                    metrics.quality_score >= 80
                      ? 'text-emerald-400'
                      : metrics.quality_score >= 55
                      ? 'text-amber-400'
                      : 'text-rose-400'
                  }`}
                >
                  {metrics.quality_score}
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 text-center">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Time Big-O</div>
                <div className="text-lg font-bold font-mono text-cyan-300 mt-1">{metrics.time_complexity}</div>
              </div>
              <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 text-center">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Findings</div>
                <div className="text-2xl font-bold font-mono text-white mt-0.5">{findings.length}</div>
              </div>
            </div>
          )}

          {summary && (
            <div className="px-4 py-3 border-b border-slate-800/70 bg-cyan-500/5 text-xs text-slate-300 leading-relaxed">
              {summary}
            </div>
          )}

          {/* Filter Pills */}
          <div className="px-4 py-2.5 border-b border-slate-800/70 flex items-center gap-1.5 overflow-x-auto">
            {['all', 'security', 'critical', 'warning', 'performance', 'style'].map((sev) => (
              <button
                key={sev}
                onClick={() => setSeverityFilter(sev)}
                className={`px-2.5 py-1 rounded-md text-[10px] font-mono uppercase border transition ${
                  severityFilter === sev
                    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>

          {/* Findings List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {visibleFindings.length === 0 && !streaming && (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 px-6">
                <Zap className="h-8 w-8 text-slate-700 mb-3" />
                <p className="text-sm font-medium text-slate-300">Ready to audit your code</p>
                <p className="text-xs mt-1">
                  Paste code or pick a preset PR above, then click <strong className="text-cyan-300">Run SSE Review</strong> to stream bugs, OWASP security alerts, and a production refactor diff.
                </p>
              </div>
            )}

            {visibleFindings.map((f) => (
              <div key={f.id} className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {f.severity === 'security' || f.severity === 'critical' ? (
                      <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                    )}
                    <h4 className="text-xs font-bold text-white leading-tight">{f.title}</h4>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-mono text-slate-400 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800">
                      L{f.line}
                    </span>
                    <span className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border ${SEVERITY_STYLES[f.severity] || SEVERITY_STYLES.info}`}>
                      {f.severity}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{f.explanation}</p>
                <div className="rounded-lg bg-emerald-500/5 border border-emerald-500/20 px-3 py-2 text-[11px] text-emerald-200">
                  <strong className="text-emerald-400">Fix:</strong> {f.suggestion}
                </div>
                {f.code_snippet && (
                  <pre className="rounded bg-slate-950 px-2.5 py-1.5 text-[10px] font-mono text-slate-400 overflow-x-auto">
                    {f.code_snippet}
                  </pre>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
