import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { Sidebar } from './components/Sidebar';
import { CodeReviewLabPage } from './pages/CodeReviewLabPage';
import { DashboardPage } from './pages/DashboardPage';
import { HistoryPage } from './pages/HistoryPage';
import { InterviewStudioPage } from './pages/InterviewStudioPage';
import { ProblemsPage } from './pages/ProblemsPage';
import { SystemOpsPage } from './pages/SystemOpsPage';
import { useAppStore } from './store/useAppStore';

export function App() {
  const { user, authChecked, view, bootstrapAuth, toast, clearToast } = useAppStore();

  useEffect(() => {
    bootstrapAuth();
  }, [bootstrapAuth]);

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#060911] flex items-center justify-center text-slate-400 gap-2.5">
        <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
        Loading CodePulse AI Studio...
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen />
        <ToastOverlay toast={toast} onClose={clearToast} />
      </>
    );
  }

  const isFullscreenStudio = view === 'interview' || view === 'review';

  return (
    <div className="h-screen flex bg-[#060911] text-slate-100 overflow-hidden">
      <Sidebar />
      <main className={`flex-1 min-w-0 ${isFullscreenStudio ? 'overflow-hidden' : 'overflow-y-auto studio-grid-bg'}`}>
        {view === 'dashboard' && <DashboardPage />}
        {view === 'problems' && <ProblemsPage />}
        {view === 'interview' && <InterviewStudioPage />}
        {view === 'review' && <CodeReviewLabPage />}
        {view === 'history' && <HistoryPage />}
        {view === 'settings' && <SystemOpsPage />}
      </main>
      <ToastOverlay toast={toast} onClose={clearToast} />
    </div>
  );
}

const ToastOverlay: React.FC<{
  toast: { id: number; message: string; type: 'info' | 'success' | 'error' } | null;
  onClose: () => void;
}> = ({ toast, onClose }) => (
  <AnimatePresence>
    {toast && (
      <motion.div
        key={toast.id}
        initial={{ opacity: 0, y: 18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.96 }}
        className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl px-4 py-3 text-xs font-medium shadow-2xl border backdrop-blur-md ${
          toast.type === 'success'
            ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
            : toast.type === 'error'
            ? 'bg-rose-950/90 border-rose-500/40 text-rose-200'
            : 'bg-slate-900/95 border-cyan-500/35 text-slate-100'
        }`}
      >
        {toast.type === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
        {toast.type === 'error' && <XCircle className="h-4 w-4 text-rose-400" />}
        {toast.type === 'info' && <Info className="h-4 w-4 text-cyan-400" />}
        <span>{toast.message}</span>
        <button onClick={onClose} className="ml-1 opacity-70 hover:opacity-100">
          <X className="h-3.5 w-3.5" />
        </button>
      </motion.div>
    )}
  </AnimatePresence>
);

export default App;
