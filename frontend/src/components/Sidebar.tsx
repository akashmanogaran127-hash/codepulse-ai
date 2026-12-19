import React from 'react';
import {
  Activity,
  BookOpen,
  Cpu,
  Flame,
  History,
  LayoutDashboard,
  LogOut,
  Mic,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { AppView } from '../types';

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: React.FC<{ className?: string }>; badge?: string }> = [
  { id: 'dashboard', label: 'Command Center', icon: LayoutDashboard },
  { id: 'interview', label: 'Interview Studio', icon: Mic, badge: 'LIVE' },
  { id: 'review', label: 'Code Review Lab', icon: ShieldCheck, badge: 'SSE' },
  { id: 'problems', label: 'Problem Bank', icon: BookOpen },
  { id: 'history', label: 'Debriefs & History', icon: History },
  { id: 'settings', label: 'System Ops & AI', icon: Activity },
];

export const Sidebar: React.FC = () => {
  const { user, view, setView, signOut, systemStatus, activeSession } = useAppStore();

  const dbHealthy = systemStatus?.services.database.status === 'healthy';
  const cacheEngine = systemStatus?.services.cache.engine || 'memory';
  const aiProvider = systemStatus?.services.ai_engine.active_provider || 'local_coach';

  return (
    <aside className="w-64 shrink-0 border-r border-slate-800/80 bg-[#080C15] flex flex-col justify-between select-none">
      <div>
        {/* Brand */}
        <div className="px-5 py-5 flex items-center gap-3 border-b border-slate-800/60">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-600 flex items-center justify-center shadow-glow">
            <Cpu className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="font-bold text-white tracking-tight leading-none flex items-center gap-1.5">
              CodePulse <span className="text-cyan-400 text-xs font-mono">AI</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Production Coach Studio</div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            const hasLive = item.id === 'interview' && activeSession?.status === 'active';
            return (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? 'bg-gradient-to-r from-cyan-500/15 to-indigo-500/10 text-cyan-300 border border-cyan-500/25 shadow-sm'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/45 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <item.icon className={`h-4 w-4 ${active ? 'text-cyan-400' : 'text-slate-500'}`} />
                  {item.label}
                </span>
                {item.badge && (
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md border ${
                      hasLive
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 animate-pulse'
                        : 'bg-slate-800/80 text-slate-400 border-slate-700/70'
                    }`}
                  >
                    {hasLive ? 'ON' : item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Live Stack Health Pill */}
        <div className="mx-3 mt-4 rounded-xl bg-slate-900/70 border border-slate-800/80 p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
            <span>Backend Telemetry</span>
            <span className="flex items-center gap-1.5 text-emerald-400">
              <span className={`h-2 w-2 rounded-full ${dbHealthy ? 'bg-emerald-400' : 'bg-amber-400'} animate-pulse`} />
              {dbHealthy ? 'Online' : 'Sync'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
            <div className="rounded-md bg-slate-950/70 px-2 py-1 border border-slate-800/70 text-slate-300 truncate">
              Cache: {cacheEngine}
            </div>
            <div className="rounded-md bg-slate-950/70 px-2 py-1 border border-slate-800/70 text-cyan-300 truncate">
              AI: {aiProvider === 'local_coach' ? 'AST Local' : aiProvider}
            </div>
          </div>
        </div>
      </div>

      {/* User Footer */}
      {user && (
        <div className="p-3 border-t border-slate-800/70 space-y-2.5">
          <div className="flex items-center gap-2 px-2">
            <div className="flex-1 flex items-center gap-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 px-2 py-1 text-[11px] font-medium text-amber-300">
              <Flame className="h-3.5 w-3.5" />
              {user.streak_days}d streak
            </div>
            <div className="flex-1 flex items-center gap-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 px-2 py-1 text-[11px] font-medium text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              {user.xp_points} XP
            </div>
          </div>

          <div className="flex items-center justify-between px-2 py-1.5 rounded-xl bg-slate-900/60">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 shrink-0 rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center text-xs font-bold text-white">
                {user.full_name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">{user.full_name}</div>
                <div className="text-[10px] text-slate-400 truncate">{user.target_role}</div>
              </div>
            </div>
            <button
              onClick={signOut}
              title="Sign Out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
