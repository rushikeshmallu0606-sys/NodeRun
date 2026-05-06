import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Target, 
  ChevronRight, 
  Shield, 
  Zap, 
  Flag,
  Crosshair
} from 'lucide-react';
import { cn } from '../lib/utils';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useFirebase, handleFirestoreError, OperationType } from './FirebaseProvider';
import { Priority } from '../types';

interface QuickObjectiveCreatorProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDate: Date;
}

export default function QuickObjectiveCreator({ isOpen, onClose, selectedDate }: QuickObjectiveCreatorProps) {
  const { user } = useFirebase();
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [isDeploying, setIsDeploying] = useState(false);

  const handleDeploy = async () => {
    if (!user || !title.trim()) return;
    setIsDeploying(true);
    try {
      await addDoc(collection(db, 'tasks'), {
        title: title.trim(),
        description: 'Scheduled via Tactical Calendar.',
        priority,
        dueDate: selectedDate.toISOString(),
        completed: false,
        userId: user.uid,
        points: priority === 'high' ? 50 : priority === 'medium' ? 30 : 10,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      setTitle('');
      onClose();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'tasks');
    } finally {
      setIsDeploying(false);
    }
  };

  const priorities: { id: Priority; label: string; icon: any; color: string }[] = [
    { id: 'low', label: 'Routine', icon: Flag, color: 'text-slate-400' },
    { id: 'medium', label: 'Priority', icon: Zap, color: 'text-orange-500' },
    { id: 'high', label: 'Critical', icon: Shield, color: 'text-rose-500' },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-md z-[500]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg bg-white dark:bg-slate-900 rounded-[3rem] shadow-2xl z-[501] overflow-hidden border border-slate-100 dark:border-slate-800"
          >
            <div className="absolute top-0 left-0 w-full h-1.5 bg-indigo-600">
               <motion.div 
                 initial={{ width: 0 }}
                 animate={{ width: isDeploying ? '100%' : '0%' }}
                 className="h-full bg-white/20"
               />
            </div>

            <div className="p-8 lg:p-12 space-y-10">
               <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                     <div className="w-10 h-10 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-indigo-200">
                        <Crosshair className="w-5 h-5" />
                     </div>
                     <div>
                        <h3 className="text-xl font-black text-slate-800 dark:text-white tracking-tight uppercase leading-none">Tactical Input</h3>
                        <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-1">Targeting: {selectedDate.toLocaleDateString()}</p>
                     </div>
                  </div>
                  <button onClick={onClose} className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors">
                     <X className="w-5 h-5 text-slate-400" />
                  </button>
               </div>

               <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 block ml-1">Mission Objective</label>
                  <input
                    autoFocus
                    type="text"
                    placeholder="Enter short-term goal..."
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleDeploy()}
                    className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-indigo-500 rounded-2xl px-6 py-4 text-sm font-bold text-slate-800 dark:text-white outline-none transition-all placeholder:text-slate-300 dark:placeholder:text-slate-700"
                  />
               </div>

               <div className="grid grid-cols-3 gap-4">
                  {priorities.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setPriority(p.id)}
                      className={cn(
                        "p-4 rounded-3xl border-2 transition-all flex flex-col items-center gap-3 group relative overflow-hidden",
                        priority === p.id 
                          ? "bg-indigo-600 border-indigo-600 text-white shadow-xl shadow-indigo-100" 
                          : "bg-white dark:bg-slate-900 border-slate-50 dark:border-slate-800 text-slate-400 hover:border-indigo-100 dark:hover:border-indigo-900"
                      )}
                    >
                      <p.icon className={cn("w-5 h-5", priority === p.id ? "text-white" : p.color)} />
                      <span className="text-[9px] font-black uppercase tracking-widest">{p.label}</span>
                      {priority === p.id && (
                        <motion.div 
                          layoutId="active-bg"
                          className="absolute inset-0 bg-white/10"
                        />
                      )}
                    </button>
                  ))}
               </div>

               <button
                 disabled={isDeploying || !title.trim()}
                 onClick={handleDeploy}
                 className="w-full py-5 bg-slate-900 dark:bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-[0.3em] text-[10px] flex items-center justify-center gap-3 group hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50 disabled:grayscale"
               >
                  {isDeploying ? 'Syncing...' : (
                    <>
                      Deploy Objective <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </>
                  )}
               </button>
            </div>
            
            <div className="px-8 lg:px-12 py-6 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
               <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-emerald-500" />
                  <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Success Rate Optimizer Active</span>
               </div>
               <span className="text-[9px] font-black uppercase tracking-widest text-slate-300 dark:text-slate-600">Protocol 4.0</span>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
