import React, { useCallback, useEffect, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  CheckCircle2,
  Clock,
  Flag,
  Lightbulb,
  Loader2,
  Mic,
  MicOff,
  Play,
  Send,
  Terminal,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { VoiceWaveform } from '../components/VoiceWaveform';
import { RichText } from '../components/RichText';
import { api, buildInterviewWsUrl } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import type { ExecuteCodeResponse, InterviewMessage, RubricScores } from '../types';

declare global {
  interface Window {
    SpeechRecognition?: any;
    webkitSpeechRecognition?: any;
  }
}

export const InterviewStudioPage: React.FC = () => {
  const {
    activeSession,
    setActiveSession,
    launchInterview,
    openDebrief,
    showToast,
    aiSettings,
  } = useAppStore();

  const [code, setCode] = useState('');
  const [language, setLanguage] = useState('python');
  const [messages, setMessages] = useState<InterviewMessage[]>([]);
  const [rubric, setRubric] = useState<RubricScores>({
    clarity: 62,
    correctness: 50,
    optimization: 55,
    edge_cases: 48,
    communication: 65,
  });
  const [phase, setPhase] = useState('clarification');
  const [wsConnected, setWsConnected] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [leftTab, setLeftTab] = useState<'coach' | 'problem'>('coach');
  const [execResult, setExecResult] = useState<ExecuteCodeResponse | null>(null);
  const [running, setRunning] = useState(false);
  const [ending, setEnding] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [activeProvider, setActiveProvider] = useState('local_coach');

  const wsRef = useRef<WebSocket | null>(null);
  const recognitionRef = useRef<any>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const syncTimerRef = useRef<number | null>(null);

  // Auto-create a session if user lands directly on Interview Studio
  useEffect(() => {
    if (!activeSession) {
      launchInterview('two-sum-stream', 'staff_engineer', 'python');
    }
  }, [activeSession, launchInterview]);

  // Hydrate state from activeSession
  useEffect(() => {
    if (!activeSession) return;
    setCode(activeSession.code_snapshot || activeSession.problem?.starter_code?.[activeSession.language] || '');
    setLanguage(activeSession.language || 'python');
    setMessages(activeSession.messages || []);
    setRubric(activeSession.rubric_scores || rubric);
    setPhase(activeSession.phase || 'clarification');
    setActiveProvider(activeSession.ai_provider || 'local_coach');
    setElapsed(activeSession.duration_seconds || 0);
  }, [activeSession?.id]);

  // Timer
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active') return;
    const t = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [activeSession?.id, activeSession?.status]);

  // Scroll transcript to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingText]);

  const speakText = useCallback(
    (text: string) => {
      if (!aiSettings.voiceAutoSpeak || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const clean = text.replace(/\*\*/g, '').replace(/`/g, '').replace(/💡/g, '');
        const utter = new SpeechSynthesisUtterance(clean);
        utter.rate = aiSettings.voiceRate || 1.02;
        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => setIsSpeaking(false);
        utter.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utter);
      } catch {
        setIsSpeaking(false);
      }
    },
    [aiSettings.voiceAutoSpeak, aiSettings.voiceRate]
  );

  // WebSocket lifecycle
  useEffect(() => {
    if (!activeSession?.id) return;
    const ws = new WebSocket(buildInterviewWsUrl(activeSession.id));
    wsRef.current = ws;

    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onerror = () => setWsConnected(false);

    ws.onmessage = (evt) => {
      try {
        const payload = JSON.parse(evt.data);
        if (payload.type === 'connected') {
          setPhase(payload.phase);
          if (payload.rubric_scores) setRubric(payload.rubric_scores);
          if (payload.ai_provider) setActiveProvider(payload.ai_provider);
        } else if (payload.type === 'rubric_update') {
          setRubric(payload.rubric_scores);
          setPhase(payload.phase);
        } else if (payload.type === 'ai_stream_start') {
          setIsStreaming(true);
          setStreamingText('');
        } else if (payload.type === 'ai_token') {
          setStreamingText((prev) => prev + payload.delta);
          if (payload.provider) setActiveProvider(payload.provider);
        } else if (payload.type === 'ai_stream_end') {
          setIsStreaming(false);
          setStreamingText('');
          const aiMsg: InterviewMessage = {
            id: payload.message_id || String(Date.now()),
            role: 'interviewer',
            content: payload.content,
            is_voice: false,
            created_at: new Date().toISOString(),
          };
          setMessages((prev) => [...prev, aiMsg]);
          speakText(payload.content);
        }
      } catch {
        // ignore parse errors
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, [activeSession?.id, speakText]);

  // Debounced live code sync over WebSocket
  const handleCodeChange = (nextCode: string | undefined) => {
    const val = nextCode ?? '';
    setCode(val);
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({ type: 'code_sync', code: val, language, duration_seconds: elapsed })
        );
      } else if (activeSession) {
        api.syncCode(activeSession.id, val, language, elapsed).catch(() => {});
      }
    }, 650);
  };

  const handleLanguageChange = (nextLang: string) => {
    setLanguage(nextLang);
    const starter = activeSession?.problem?.starter_code?.[nextLang];
    if (starter && window.confirm(`Switch editor language to ${nextLang} and load starter template?`)) {
      setCode(starter);
    }
  };

  const sendMessage = (text: string, isVoice = false) => {
    const trimmed = text.trim();
    if (!trimmed || !activeSession) return;
    const optimistic: InterviewMessage = {
      id: `local-${Date.now()}`,
      role: 'candidate',
      content: trimmed,
      is_voice: isVoice,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);
    setInputText('');

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'candidate_message',
          content: trimmed,
          is_voice: isVoice,
          code,
          language,
          provider: aiSettings.provider,
          api_key: aiSettings.apiKey || undefined,
        })
      );
    } else {
      showToast('WebSocket reconnecting — please try again in a second.', 'error');
    }
  };

  // Voice STT toggle (Web Speech API)
  const toggleMic = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Speech recognition requires Chrome/Edge. You can type your answer below!', 'info');
      return;
    }
    const rec = new SpeechRec();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = 'en-US';
    let finalTranscript = '';

    rec.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) finalTranscript += res[0].transcript;
        else interim += res[0].transcript;
      }
      setInputText(finalTranscript || interim);
    };
    rec.onend = () => {
      setIsListening(false);
      if (finalTranscript.trim()) {
        sendMessage(finalTranscript, true);
      }
    };
    rec.onerror = () => {
      setIsListening(false);
      showToast('Mic permission blocked or unavailable.', 'error');
    };
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const handleRunTests = async () => {
    if (!activeSession) return;
    setRunning(true);
    try {
      const res = await api.executeCode({
        code,
        language,
        problem_id: activeSession.problem_id,
        session_id: activeSession.id,
      });
      setExecResult(res);
      if (res.status === 'passed') {
        showToast(`All ${res.passed_count}/${res.total_count} tests passed in ${res.runtime_ms}ms!`, 'success');
      } else {
        showToast(`Tests: ${res.passed_count}/${res.total_count} passed (${res.status})`, 'info');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Execution failed', 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleHint = async () => {
    if (!activeSession) return;
    try {
      const res = await api.requestHint(activeSession.id);
      setMessages((prev) => [
        ...prev,
        {
          id: res.message_id,
          role: 'interviewer',
          content: `💡 **Hint ${res.hints_used}:** ${res.hint}`,
          is_voice: false,
          signal_tag: 'hint',
          created_at: new Date().toISOString(),
        },
      ]);
      speakText(res.hint);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Hint unavailable', 'error');
    }
  };

  const handleEndSession = async () => {
    if (!activeSession) return;
    setEnding(true);
    try {
      const ended = await api.endInterview(activeSession.id);
      setActiveSession(ended);
      showToast('Debrief report generated!', 'success');
      openDebrief(ended.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to finish session', 'error');
    } finally {
      setEnding(false);
    }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  if (!activeSession) {
    return (
      <div className="h-full flex items-center justify-center text-slate-400 gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
        Initializing real-time interview studio...
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-[#060911] overflow-hidden">
      {/* Studio Top Bar */}
      <header className="h-14 shrink-0 border-b border-slate-800/80 bg-[#080C15] px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="text-sm font-bold text-white truncate">
            {activeSession.problem?.title || activeSession.problem_id}
          </div>
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
              activeSession.problem?.difficulty === 'Easy'
                ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25'
                : activeSession.problem?.difficulty === 'Hard'
                ? 'text-rose-300 bg-rose-500/10 border-rose-500/25'
                : 'text-amber-300 bg-amber-500/10 border-amber-500/25'
            }`}
          >
            {activeSession.problem?.difficulty}
          </span>
          <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 bg-slate-900 border border-slate-800 px-2 py-0.5 rounded-md">
            Phase: <span className="text-cyan-300 capitalize">{phase.replace('_', ' ')}</span>
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div
            className={`flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-lg border ${
              wsConnected
                ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25'
                : 'text-amber-300 bg-amber-500/10 border-amber-500/25'
            }`}
          >
            {wsConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {wsConnected ? 'WS Live' : 'Connecting'}
          </div>

          <div className="flex items-center gap-1.5 text-xs font-mono text-slate-200 bg-slate-900 border border-slate-800 px-2.5 py-1 rounded-lg">
            <Clock className="h-3.5 w-3.5 text-cyan-400" />
            {formatTime(elapsed)}
          </div>

          <button
            onClick={handleHint}
            className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/25 px-3 py-1.5 rounded-lg transition"
          >
            <Lightbulb className="h-3.5 w-3.5" /> Hint
          </button>

          <button
            onClick={handleEndSession}
            disabled={ending}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 px-3.5 py-1.5 rounded-lg transition disabled:opacity-60"
          >
            <Flag className="h-3.5 w-3.5" />
            {ending ? 'Scoring...' : 'Finish & Debrief'}
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 grid lg:grid-cols-12">
        {/* LEFT: Voice AI Coach + Problem Brief */}
        <section className="lg:col-span-5 flex flex-col border-r border-slate-800/80 min-h-0 bg-[#080D18]">
          {/* Tab Switch + Voice Visualizer */}
          <div className="px-4 py-3 border-b border-slate-800/70 flex items-center justify-between gap-2">
            <div className="flex rounded-lg bg-slate-900 p-0.5 border border-slate-800">
              <button
                onClick={() => setLeftTab('coach')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                  leftTab === 'coach' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Voice Coach ({messages.length})
              </button>
              <button
                onClick={() => setLeftTab('problem')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                  leftTab === 'problem' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Problem Brief
              </button>
            </div>
            <div className="flex items-center gap-2">
              <VoiceWaveform
                isListening={isListening}
                isSpeaking={isSpeaking}
                isStreaming={isStreaming}
              />
              {isSpeaking && (
                <button
                  onClick={() => window.speechSynthesis.cancel()}
                  title="Stop speaking"
                  className="p-1 rounded bg-slate-800 text-cyan-400 hover:text-white"
                >
                  <VolumeX className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Live Rubric Signal Strip */}
          <div className="px-4 py-2 border-b border-slate-800/60 bg-slate-950/40 grid grid-cols-5 gap-2">
            {(['clarity', 'correctness', 'optimization', 'edge_cases', 'communication'] as const).map((k) => {
              const val = Math.round(rubric[k] ?? 55);
              return (
                <div key={k} className="space-y-1">
                  <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-slate-400">
                    <span className="truncate">{k.replace('_', ' ')}</span>
                    <span className="font-mono text-slate-200">{val}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        val >= 78 ? 'bg-emerald-400' : val >= 60 ? 'bg-cyan-400' : 'bg-indigo-400'
                      }`}
                      style={{ width: `${Math.min(100, val)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Content Body */}
          {leftTab === 'problem' ? (
            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
              <div className="text-slate-300 leading-relaxed whitespace-pre-line">
                {activeSession.problem?.description}
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Examples</h4>
                <div className="space-y-2.5">
                  {activeSession.problem?.examples.map((ex, i) => (
                    <div key={i} className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 font-mono text-xs space-y-1">
                      <div><span className="text-slate-500">Input: </span><span className="text-slate-200">{ex.input}</span></div>
                      <div><span className="text-slate-500">Output: </span><span className="text-emerald-300">{ex.output}</span></div>
                      {ex.explanation && <div className="text-slate-400 font-sans pt-0.5">{ex.explanation}</div>}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Constraints</h4>
                <ul className="space-y-1.5 text-xs text-slate-300 list-disc list-inside">
                  {activeSession.problem?.constraints.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl bg-cyan-500/5 border border-cyan-500/20 p-3 text-xs flex items-center justify-between font-mono">
                <span className="text-slate-400">Optimal Target</span>
                <span className="text-cyan-300">
                  {activeSession.problem?.expected_time_complexity} · {activeSession.problem?.expected_space_complexity}
                </span>
              </div>
            </div>
          ) : (
            <>
              {/* Transcript */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
                {messages.map((m) => {
                  const isAI = m.role === 'interviewer';
                  return (
                    <div key={m.id} className={`flex ${isAI ? 'justify-start' : 'justify-end'}`}>
                      <div
                        className={`max-w-[90%] rounded-2xl px-4 py-3 text-xs sm:text-[13px] ${
                          isAI
                            ? 'bg-slate-900/95 border border-slate-800 text-slate-200 rounded-tl-sm'
                            : 'bg-gradient-to-br from-cyan-600/30 to-indigo-600/30 border border-cyan-500/30 text-white rounded-tr-sm'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1 text-[10px] font-mono text-slate-400">
                          <span className={isAI ? 'text-cyan-400' : 'text-indigo-300'}>
                            {isAI ? `AI Coach (${activeProvider === 'local_coach' ? 'AST' : activeProvider})` : 'You'}
                          </span>
                          {m.is_voice && <span className="text-rose-300">🎙 Voice</span>}
                        </div>
                        <RichText text={m.content} />
                      </div>
                    </div>
                  );
                })}

                {isStreaming && (
                  <div className="flex justify-start">
                    <div className="max-w-[90%] rounded-2xl rounded-tl-sm px-4 py-3 text-[13px] bg-slate-900/95 border border-cyan-500/30 text-slate-200">
                      <div className="text-[10px] font-mono text-cyan-400 mb-1 flex items-center gap-1.5">
                        <Volume2 className="h-3 w-3 animate-pulse" /> Streaming response...
                      </div>
                      <RichText text={streamingText} />
                      <span className="typing-cursor" />
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Voice + Text Composer */}
              <div className="p-3.5 border-t border-slate-800/80 bg-[#070B14] space-y-2">
                <div className="flex items-center gap-2">
                  <button
                    onClick={toggleMic}
                    title={isListening ? 'Stop listening & send' : 'Speak your answer'}
                    className={`h-10 w-10 shrink-0 rounded-xl flex items-center justify-center border transition ${
                      isListening
                        ? 'bg-rose-500/20 border-rose-500 text-rose-300 animate-pulse shadow-lg shadow-rose-500/20'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/50'
                    }`}
                  >
                    {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>

                  <input
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        sendMessage(inputText, false);
                      }
                    }}
                    placeholder={isListening ? 'Listening... speak clearly' : 'Explain your approach, complexity, or ask a question...'}
                    className="flex-1 h-10 rounded-xl bg-slate-950/90 border border-slate-800 px-3.5 text-sm text-white focus:outline-none focus:border-cyan-500/60"
                  />

                  <button
                    onClick={() => sendMessage(inputText, false)}
                    disabled={!inputText.trim() || isStreaming}
                    className="h-10 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {[
                    'My approach is O(n) time using a hash map',
                    'What edge cases should I test?',
                    'How would this scale in Redis at 50k QPS?',
                  ].map((chip) => (
                    <button
                      key={chip}
                      onClick={() => sendMessage(chip, false)}
                      className="shrink-0 text-[10px] rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-800 px-2.5 py-1 text-slate-400 hover:text-cyan-300 transition"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>

        {/* RIGHT: Monaco IDE + Test Console */}
        <section className="lg:col-span-7 flex flex-col min-h-0">
          {/* Editor Toolbar */}
          <div className="h-11 shrink-0 px-4 border-b border-slate-800/80 bg-[#0A101D] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <select
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="rounded-lg bg-slate-900 border border-slate-700/80 px-2.5 py-1 text-xs font-mono text-slate-200 focus:outline-none"
              >
                <option value="python">python</option>
                <option value="javascript">javascript</option>
                <option value="typescript">typescript</option>
              </select>
              <span className="text-[11px] font-mono text-slate-500">
                fn: <span className="text-slate-300">{activeSession.problem?.entry_function}</span>
              </span>
            </div>

            <button
              onClick={handleRunTests}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-3.5 py-1.5 transition disabled:opacity-60"
            >
              {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              {running ? 'Running...' : 'Run Tests'}
            </button>
          </div>

          {/* Monaco Editor */}
          <div className="flex-1 min-h-[260px]">
            <Editor
              height="100%"
              language={language}
              value={code}
              onChange={handleCodeChange}
              theme="vs-dark"
              options={{
                fontSize: 13.5,
                fontFamily: "'JetBrains Mono', monospace",
                minimap: { enabled: false },
                padding: { top: 14 },
                scrollBeyondLastLine: false,
                smoothScrolling: true,
                cursorBlinking: 'smooth',
                automaticLayout: true,
              }}
            />
          </div>

          {/* Execution Console */}
          <div className="h-52 shrink-0 border-t border-slate-800/90 bg-[#070B14] flex flex-col">
            <div className="px-4 py-2 border-b border-slate-800/70 flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 font-mono text-slate-300">
                <Terminal className="h-3.5 w-3.5 text-cyan-400" />
                Test Console
              </span>
              {execResult && (
                <div className="flex items-center gap-3 font-mono text-[11px]">
                  <span
                    className={
                      execResult.status === 'passed'
                        ? 'text-emerald-400'
                        : execResult.status === 'partial'
                        ? 'text-amber-400'
                        : 'text-rose-400'
                    }
                  >
                    {execResult.passed_count}/{execResult.total_count} Passed
                  </span>
                  <span className="text-slate-500">{execResult.runtime_ms} ms</span>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2 font-mono text-xs">
              {!execResult ? (
                <div className="h-full flex items-center justify-center text-slate-500 text-xs">
                  Hit <span className="mx-1 text-emerald-400 font-semibold">Run Tests</span> to execute your code inside the isolated sandbox.
                </div>
              ) : (
                <>
                  {execResult.stderr && (
                    <pre className="rounded-lg bg-rose-500/10 border border-rose-500/25 p-2.5 text-rose-300 whitespace-pre-wrap text-[11px]">
                      {execResult.stderr}
                    </pre>
                  )}
                  <div className="grid sm:grid-cols-2 gap-2">
                    {execResult.results.map((r) => (
                      <div
                        key={r.index}
                        className={`rounded-lg p-2.5 border ${
                          r.passed
                            ? 'bg-emerald-500/5 border-emerald-500/20'
                            : 'bg-rose-500/5 border-rose-500/25'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                            {r.passed ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 text-rose-400" />
                            )}
                            Case #{r.index}
                          </span>
                          <span className="text-[10px] text-slate-500">{r.runtime_ms}ms</span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">in: {r.input_preview}</div>
                        <div className="text-[11px] text-emerald-300 truncate">exp: {r.expected}</div>
                        {!r.passed && (
                          <div className="text-[11px] text-rose-300 truncate">
                            got: {r.error || r.actual}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  {execResult.stdout && (
                    <pre className="rounded-lg bg-slate-900 border border-slate-800 p-2 text-slate-300 text-[11px]">
                      {execResult.stdout}
                    </pre>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
