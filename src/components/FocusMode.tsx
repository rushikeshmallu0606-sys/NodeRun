import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Play, 
  Pause, 
  RotateCcw, 
  CheckCircle2, 
  Zap, 
  ShieldCheck,
  Target,
  Trophy,
  Brain
} from 'lucide-react';
import { cn } from '../lib/utils';
import { Task } from '../types';
import { collection, query, where, onSnapshot, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useFirebase, handleFirestoreError, OperationType } from './FirebaseProvider';
import { NotificationService } from '../services/notificationService';

export default function FocusMode({ onClose }: { onClose: () => void }) {
  const { user, profile } = useFirebase();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [timeLeft, setTimeLeft] = useState(25 * 60);
  const [isActive, setIsActive] = useState(false);
  const [isFinished, setIsFinished] = useState(false);

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      query(collection(db, 'tasks'), where('userId', '==', user.uid), where('completed', '==', false)),
      (s) => {
        const list = s.docs.map(d => ({ id: d.id, ...d.data() } as Task));
        setTasks(list);
      }
    );
    return unsub;
  }, [user]);

  useEffect(() => {
    let interval: any = null;
    if (isActive && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (timeLeft === 0) {
      handleFinish();
    }
    return () => clearInterval(interval);
  }, [isActive, timeLeft]);

  const handleFinish = async () => {
    setIsActive(false);
    setIsFinished(true);
    NotificationService.notify('Neural Cycle Complete', 'Focus session finished. Brain data updated.');
    
    // Reward for focus
    if (user && profile) {
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        xp: (profile.xp || 0) + 100, // Large bonus for focus
        updatedAt: serverTimestamp()
      });
    }
  };

  const toggleTimer = () => setIsActive(!isActive);
  const resetTimer = () => {
    setIsActive(false);
    setTimeLeft(25 * 60);
    setIsFinished(false);
  };

  const completeTask = async () => {
    if (!selectedTask?.id || !user) return;
    try {
      await updateDoc(doc(db, 'tasks', selectedTask.id), {
        completed: true,
        updatedAt: serverTimestamp()
      });
      // Additional task XP logic is in Tasks.tsx but we add extra here for focus
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
         xp: (profile?.xp || 0) + 50,
         updatedAt: serverTimestamp()
      });
      setSelectedTask(null);
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `tasks/${selectedTask.id}`);
    }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 bg-slate-950 z-[300] flex flex-col font-sans text-white overflow-hidden">
      {/* Background Visuals */}
      <div className="absolute inset-0 z-0">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-indigo-600/10 rounded-full blur-[120px]" />
        <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-indigo-500/5 rounded-full blur-[80px]" />
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-rose-500/5 rounded-full blur-[80px]" />
      </div>

      {/* Top Bar */}
      <div className="relative z-10 px-8 py-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Brain className="w-6 h-6 text-indigo-400" />
          <span className="text-[10px] font-black uppercase tracking-[0.3em] text-indigo-300">Neural Sync: Active</span>
        </div>
        <button 
          onClick={onClose}
          className="p-3 bg-white/5 hover:bg-white/10 rounded-2xl transition-all group"
        >
          <X className="w-5 h-5 text-slate-400 group-hover:text-white" />
        </button>
      </div>

      <div className="flex-1 relative z-10 flex flex-col items-center justify-center px-6 max-w-4xl mx-auto w-full">
        {!selectedTask ? (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full space-y-8"
          >
             <div className="text-center space-y-2">
                <h2 className="text-4xl font-black tracking-tight uppercase">Select Objective</h2>
                <p className="text-slate-400 font-medium">Identify your high-value target for this focus cycle.</p>
             </div>
             <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                {tasks.map(task => (
                  <button
                    key={task.id}
                    onClick={() => setSelectedTask(task)}
                    className="p-6 bg-white/5 border border-white/5 hover:border-indigo-500/50 hover:bg-white/10 rounded-3xl transition-all text-left flex flex-col justify-between h-[140px] group"
                  >
                    <div>
                       <div className={cn(
                          "w-2 h-2 rounded-full mb-3",
                          task.priority === 'high' ? 'bg-rose-500' : task.priority === 'medium' ? 'bg-orange-500' : 'bg-slate-500'
                       )} />
                       <h3 className="font-bold text-lg line-clamp-2 leading-tight group-hover:text-indigo-400 transition-colors">{task.title}</h3>
                    </div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">{task.priority} Priority</p>
                  </button>
                ))}
             </div>
             {tasks.length === 0 && (
               <div className="text-center p-12 border border-dashed border-white/10 rounded-[2.5rem]">
                  <Target className="w-12 h-12 text-white/10 mx-auto mb-4" />
                  <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">No active targets found in Task Force</p>
               </div>
             )}
          </motion.div>
        ) : (
          <div className="w-full flex flex-col items-center space-y-12">
             <motion.div 
               initial={{ scale: 0.9, opacity: 0 }}
               animate={{ scale: 1, opacity: 1 }}
               className="text-center space-y-4"
             >
                <div className="px-4 py-1.5 bg-indigo-500/10 text-indigo-400 rounded-full text-[10px] font-black uppercase tracking-widest border border-indigo-500/20 mx-auto w-fit">
                   Current Target: {selectedTask.priority}
                </div>
                <h2 className="text-3xl font-black tracking-tight sm:text-5xl">{selectedTask.title}</h2>
             </motion.div>

             <div className="relative">
                <div className="text-[120px] sm:text-[180px] font-black tracking-tighter leading-none text-white select-none opacity-20 blur-[2px] absolute inset-0 text-center">
                   {formatTime(timeLeft)}
                </div>
                <div className="text-[120px] sm:text-[180px] font-black tracking-tighter leading-none text-white relative text-center">
                   {formatTime(timeLeft)}
                </div>
             </div>

             <div className="flex items-center gap-6">
                <button 
                  onClick={resetTimer}
                  className="p-6 bg-white/5 hover:bg-white/10 rounded-full transition-all text-slate-400 hover:text-white"
                >
                  <RotateCcw className="w-6 h-6" />
                </button>
                <button 
                  onClick={toggleTimer}
                  className={cn(
                    "w-24 h-24 rounded-full flex items-center justify-center transition-all shadow-2xl active:scale-95",
                    isActive 
                      ? "bg-rose-500 text-white shadow-rose-500/20" 
                      : "bg-indigo-600 text-white shadow-indigo-600/20"
                  )}
                >
                  {isActive ? <Pause className="w-10 h-10" /> : <Play className="w-10 h-10 ml-1" />}
                </button>
                <button 
                  onClick={completeTask}
                  className="p-6 bg-white/5 hover:bg-white/10 rounded-full transition-all text-slate-400 hover:text-emerald-400"
                >
                  <CheckCircle2 className="w-6 h-6" />
                </button>
             </div>

             <div className="grid grid-cols-3 gap-8 w-full max-w-lg mt-8">
                <div className="text-center space-y-1">
                   <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Protocol</p>
                   <p className="text-sm font-bold">Deep Work</p>
                </div>
                <div className="text-center space-y-1">
                   <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Rewards</p>
                   <p className="text-sm font-bold text-indigo-400">+150 XP</p>
                </div>
                <div className="text-center space-y-1">
                   <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Status</p>
                   <p className="text-sm font-bold">{isActive ? 'Synchronizing' : 'Paused'}</p>
                </div>
             </div>
          </div>
        )}
      </div>

      {/* Completion Overlay */}
      <AnimatePresence>
        {isFinished && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 bg-slate-900/90 backdrop-blur-xl z-[310] flex items-center justify-center p-6"
          >
             <motion.div 
               initial={{ scale: 0.9, y: 20 }}
               animate={{ scale: 1, y: 0 }}
               className="max-w-md w-full bg-slate-800 rounded-[3rem] p-12 text-center space-y-8 border border-white/10"
             >
                <div className="w-24 h-24 bg-indigo-600 rounded-[2rem] flex items-center justify-center mx-auto shadow-2xl">
                   <Trophy className="w-12 h-12 text-white" />
                </div>
                <div className="space-y-4">
                   <h2 className="text-3xl font-black uppercase tracking-tight">Mission Success</h2>
                   <p className="text-slate-400 font-medium leading-relaxed">Focus cycle complete. Neural pathways optimized. Large XP bonus awarded.</p>
                </div>
                <div className="p-6 bg-white/5 rounded-3xl border border-white/5">
                   <div className="flex justify-between items-center text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-2">
                      <span>Reward Summary</span>
                      <span>Execution Bonus</span>
                   </div>
                   <div className="flex justify-between items-center text-xl font-black">
                      <span>+100 XP</span>
                      <span>FOCUS LVL UP</span>
                   </div>
                </div>
                <button 
                  onClick={onClose}
                  className="w-full py-5 bg-indigo-600 text-white font-black rounded-2xl hover:bg-indigo-700 transition-all uppercase tracking-widest text-xs"
                >
                  Exit Neural Sync
                </button>
             </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(255,255,255,0.05);
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255,255,255,0.1);
          border-radius: 10px;
        }
        @keyframes shimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
      `}</style>
    </div>
  );
}
