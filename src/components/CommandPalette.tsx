import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Search, 
  Terminal, 
  CheckSquare, 
  Wallet, 
  Lightbulb, 
  Newspaper,
  Activity,
  LayoutDashboard,
  BrainCircuit,
  Sparkles,
  Loader2,
  ChevronRight
} from 'lucide-react';
import { cn } from '../lib/utils';
import { askAi } from '../services/aiService';
import { useFirebase } from './FirebaseProvider';

interface Command {
  id: string;
  label: string;
  icon: any;
  action: () => void;
  category: string;
}

export default function CommandPalette({ isOpen, onClose, onNavigate }: { 
  isOpen: boolean; 
  onClose: () => void;
  onNavigate: (view: string) => void;
}) {
  const { profile } = useFirebase();
  const [query, setQuery] = useState('');
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);

  const handleAskAi = async () => {
    if (!query.trim() || isAiLoading) return;
    setIsAiLoading(true);
    setAiResponse(null);
    try {
      const resp = await askAi(query, {
        userName: profile?.displayName,
        level: profile?.level,
        xp: profile?.xp
      });
      setAiResponse(resp);
    } finally {
      setIsAiLoading(false);
    }
  };
  
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        // Toggle handled by parent but we could also do it here if we passed state setter
      }
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const commands: Command[] = [
    { id: 'dashboard', label: 'Go to Dashboard', icon: LayoutDashboard, action: () => onNavigate('dashboard'), category: 'Navigation' },
    { id: 'tasks', label: 'Go to Tasks', icon: CheckSquare, action: () => onNavigate('tasks'), category: 'Navigation' },
    { id: 'finances', label: 'Go to Finances', icon: Wallet, action: () => onNavigate('finances'), category: 'Navigation' },
    { id: 'news', label: 'Go to News', icon: Newspaper, action: () => onNavigate('news'), category: 'Navigation' },
    { id: 'health', label: 'Go to Health', icon: Activity, action: () => onNavigate('health'), category: 'Navigation' },
    { id: 'ideas', label: 'Go to Ideas', icon: Lightbulb, action: () => onNavigate('ideas'), category: 'Navigation' },
    { id: 'reports', label: 'Go to Strategic Intel', icon: BrainCircuit, action: () => onNavigate('reports'), category: 'Navigation' },
  ];

  const filtered = commands.filter(c => c.label.toLowerCase().includes(query.toLowerCase()));

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[400]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -20 }}
            className="fixed left-1/2 top-[15%] -translate-x-1/2 w-full max-w-xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl z-[401] overflow-hidden border border-slate-100 dark:border-slate-800"
          >
            <div className="flex items-center px-6 py-5 border-b border-slate-50 dark:border-slate-800">
              <Search className="w-5 h-5 text-slate-400 mr-4" />
              <input
                autoFocus
                type="text"
                placeholder="Type a command or search..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !isAiLoading && query.trim() && filtered.length === 0) {
                    handleAskAi();
                  }
                }}
                className="flex-1 bg-transparent border-none focus:ring-0 text-slate-800 dark:text-slate-100 font-medium placeholder:text-slate-300 dark:placeholder:text-slate-700"
              />
              <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-100 dark:border-slate-700">
                <span className="text-[10px] font-black text-slate-400">ESC</span>
              </div>
              <button
                onClick={handleAskAi}
                disabled={isAiLoading || !query.trim()}
                className="ml-2 p-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition-all shadow-lg shadow-indigo-100 dark:shadow-none"
                title="Ask NodeRun AI"
              >
                {isAiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              </button>
            </div>

            <div className="max-h-[450px] overflow-y-auto p-4 custom-scrollbar">
               {aiResponse && (
                 <motion.div 
                   initial={{ opacity: 0, y: 10 }}
                   animate={{ opacity: 1, y: 0 }}
                   className="mb-6 p-5 bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800 rounded-3xl relative overflow-hidden group"
                 >
                    <div className="flex items-start gap-4 relative z-10">
                       <div className="shrink-0 p-2 bg-indigo-600 text-white rounded-xl shadow-lg shadow-indigo-200 dark:shadow-none">
                          <BrainCircuit className="w-4 h-4" />
                       </div>
                       <div className="space-y-1">
                          <p className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">Strategic Intel</p>
                          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed italic">"{aiResponse}"</p>
                       </div>
                    </div>
                    <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-600/5 rounded-full blur-2xl -mr-16 -mt-16" />
                 </motion.div>
               )}

               {filtered.length > 0 ? (
                 <div className="space-y-1">
                   {filtered.map(c => (
                     <button
                       key={c.id}
                       onClick={() => {
                         c.action();
                         onClose();
                       }}
                       className="w-full flex items-center gap-4 px-4 py-4 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800 text-left group transition-all"
                     >
                       <div className="p-2 bg-slate-100 dark:bg-slate-800 group-hover:bg-indigo-600 group-hover:text-white rounded-xl transition-colors">
                         <c.icon className="w-4 h-4" />
                       </div>
                       <div className="flex-1">
                          <p className="text-sm font-bold text-slate-800 dark:text-white">{c.label}</p>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{c.category}</p>
                       </div>
                     </button>
                   ))}
                 </div>
               ) : (
                 <div className="py-12 text-center">
                    <Terminal className="w-8 h-8 text-slate-200 dark:text-slate-800 mx-auto mb-3" />
                    <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">No matching commands</p>
                 </div>
               )}
            </div>
            
            <div className="px-6 py-3 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
               <div className="flex items-center gap-4">
                  <div className="flex items-center gap-1">
                     <span className="w-4 h-4 flex items-center justify-center bg-white dark:bg-slate-700 rounded border border-slate-200 dark:border-slate-600 text-[8px] font-black">↵</span>
                     <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Select</span>
                  </div>
                  <div className="flex items-center gap-1">
                     <span className="w-4 h-4 flex items-center justify-center bg-white dark:bg-slate-700 rounded border border-slate-200 dark:border-slate-600 text-[8px] font-black">↑↓</span>
                     <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Navigate</span>
                  </div>
               </div>
               <span className="text-[8px] font-black text-slate-300 dark:text-slate-600 uppercase tracking-[0.2em]">Matrix Command 1.0</span>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
