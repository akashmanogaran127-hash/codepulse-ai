import { create } from 'zustand';
import { api, clearTokens, saveTokens } from '../lib/api';
import type { AppView, InterviewSession, SystemStatus, TokenResponse, User } from '../types';

interface AISettings {
  provider: 'auto' | 'local_coach' | 'openai' | 'gemini' | 'anthropic';
  apiKey: string;
  voiceAutoSpeak: boolean;
  voiceRate: number;
}

interface AppState {
  user: User | null;
  authChecked: boolean;
  view: AppView;
  activeSession: InterviewSession | null;
  selectedDebriefId: string | null;
  systemStatus: SystemStatus | null;
  aiSettings: AISettings;
  toast: { id: number; message: string; type: 'info' | 'success' | 'error' } | null;

  setView: (view: AppView) => void;
  setActiveSession: (session: InterviewSession | null) => void;
  openDebrief: (sessionId: string) => void;
  showToast: (message: string, type?: 'info' | 'success' | 'error') => void;
  clearToast: () => void;
  updateAISettings: (patch: Partial<AISettings>) => void;

  bootstrapAuth: () => Promise<void>;
  applyAuth: (tokens: TokenResponse) => void;
  signOut: () => Promise<void>;
  refreshSystemStatus: () => Promise<void>;
  launchInterview: (problemId: string, persona?: string, language?: string) => Promise<void>;
}

const loadAISettings = (): AISettings => {
  try {
    const raw = localStorage.getItem('codepulse_ai_settings');
    if (raw) return { provider: 'auto', apiKey: '', voiceAutoSpeak: true, voiceRate: 1.0, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return { provider: 'auto', apiKey: '', voiceAutoSpeak: true, voiceRate: 1.0 };
};

export const useAppStore = create<AppState>((set, get) => ({
  user: null,
  authChecked: false,
  view: 'dashboard',
  activeSession: null,
  selectedDebriefId: null,
  systemStatus: null,
  aiSettings: loadAISettings(),
  toast: null,

  setView: (view) => set({ view }),
  setActiveSession: (session) => set({ activeSession: session }),
  openDebrief: (sessionId) => set({ selectedDebriefId: sessionId, view: 'history' }),

  showToast: (message, type = 'info') => {
    const id = Date.now();
    set({ toast: { id, message, type } });
    setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null });
    }, 3600);
  },
  clearToast: () => set({ toast: null }),

  updateAISettings: (patch) => {
    const next = { ...get().aiSettings, ...patch };
    localStorage.setItem('codepulse_ai_settings', JSON.stringify(next));
    set({ aiSettings: next });
  },

  bootstrapAuth: async () => {
    const token = localStorage.getItem('codepulse_access_token');
    if (!token) {
      set({ authChecked: true, user: null });
      return;
    }
    try {
      const user = await api.me();
      set({ user, authChecked: true });
      get().refreshSystemStatus();
    } catch {
      clearTokens();
      set({ user: null, authChecked: true });
    }
  },

  applyAuth: (tokens) => {
    saveTokens(tokens);
    set({ user: tokens.user, authChecked: true, view: 'dashboard' });
    get().refreshSystemStatus();
  },

  signOut: async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    clearTokens();
    set({ user: null, activeSession: null, view: 'dashboard' });
  },

  refreshSystemStatus: async () => {
    try {
      const status = await api.getSystemStatus();
      set({ systemStatus: status });
    } catch {
      // ignore transient errors
    }
  },

  launchInterview: async (problemId, persona = 'staff_engineer', language = 'python') => {
    try {
      const session = await api.createInterview({ problem_id: problemId, persona, language });
      set({ activeSession: session, view: 'interview' });
      get().showToast(`Started live interview: ${session.problem?.title || problemId}`, 'success');
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : 'Failed to start interview', 'error');
    }
  },
}));
