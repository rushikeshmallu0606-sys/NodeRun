import React, { useState, useEffect } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  Timestamp 
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useFirebase } from './FirebaseProvider';
import { 
  ChevronLeft, 
  ChevronRight, 
  CheckSquare, 
  Wallet, 
  Activity, 
  Lightbulb,
  Plus,
  Zap
} from 'lucide-react';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isSameDay, addMonths, subMonths } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { Task, Transaction, Note, WaterLog, FoodLog } from '../types';
import QuickObjectiveCreator from './QuickObjectiveCreator';

export default function Calendar() {
  const { user } = useFirebase();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [tasks, setTasks] = useState<Task[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [ideas, setIdeas] = useState<Note[]>([]);
  const [healthLogs, setHealthLogs] = useState<(WaterLog | FoodLog)[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);

  useEffect(() => {
    if (!user) return;

    // Fetch Tasks
    const tasksUnsub = onSnapshot(
      query(collection(db, 'tasks'), where('userId', '==', user.uid)),
      (s) => setTasks(s.docs.map(d => ({ id: d.id, ...d.data() } as Task)))
    );

    // Fetch Transactions
    const transUnsub = onSnapshot(
      query(collection(db, 'transactions'), where('userId', '==', user.uid)),
      (s) => setTransactions(s.docs.map(d => ({ id: d.id, ...d.data() } as Transaction)))
    );

    // Fetch Ideas
    const ideasUnsub = onSnapshot(
      query(collection(db, 'notes'), where('userId', '==', user.uid)),
      (s) => setIdeas(s.docs.map(d => ({ id: d.id, ...d.data() } as Note)))
    );

    return () => {
      tasksUnsub();
      transUnsub();
      ideasUnsub();
    };
  }, [user]);

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });

  const getEventsForDay = (date: Date) => {
    return [
      ...tasks.filter(t => isSameDay(new Date(t.dueDate), date)).map(t => ({ ...t, type: 'task' })),
      ...transactions.filter(t => isSameDay(new Date(t.date), date)).map(t => ({ ...t, type: 'transaction' })),
      ...ideas.filter(t => t.createdAt && isSameDay(new Date(t.createdAt), date)).map(t => ({ ...t, type: 'idea' }))
    ];
  };

  const selectedItems = selectedDate ? getEventsForDay(selectedDate) : [];

  return (
    <div className="space-y-4 lg:space-y-8 pb-20">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-black text-slate-800 dark:text-white tracking-tight uppercase">Operational Timeline</h1>
          <p className="text-[10px] lg:text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-1">Cross-Module Activity Log</p>
        </div>
        <div className="flex items-center justify-between lg:justify-start gap-4 bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm grow lg:grow-0">
          <button onClick={() => setCurrentDate(subMonths(currentDate, 1))} className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors">
            <ChevronLeft className="w-4 h-4 lg:w-5 lg:h-5" />
          </button>
          <span className="text-xs lg:text-sm font-black uppercase tracking-widest w-full lg:w-32 text-center text-slate-700 dark:text-slate-200">
            {format(currentDate, 'MMMM yyyy')}
          </span>
          <button onClick={() => setCurrentDate(addMonths(currentDate, 1))} className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors">
            <ChevronRight className="w-4 h-4 lg:w-5 lg:h-5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 lg:gap-8">
        <QuickObjectiveCreator 
          isOpen={isQuickAddOpen} 
          onClose={() => setIsQuickAddOpen(false)} 
          selectedDate={selectedDate || new Date()} 
        />
        {/* Calendar Grid */}
        <div className="lg:col-span-3 bg-white dark:bg-slate-900 rounded-[1.5rem] lg:rounded-[2.5rem] p-4 lg:p-8 shadow-sm border border-slate-100 dark:border-slate-800 relative overflow-hidden">
           <div className="grid grid-cols-7 gap-2 lg:gap-4 mb-4">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
              <div key={day} className="text-[8px] lg:text-[10px] font-black uppercase tracking-[0.2em] text-center text-slate-400 dark:text-slate-600">
                {day}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2 lg:gap-4">
            {/* Pad prepending empty days */}
            {Array.from({ length: monthStart.getDay() }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {days.map(day => {
              const dayEvents = getEventsForDay(day);
              const isSelected = selectedDate && isSameDay(day, selectedDate);
              const isToday = isSameDay(day, new Date());

              return (
                <button
                  key={day.toISOString()}
                  onClick={() => {
                    if (isSelected) setIsQuickAddOpen(true);
                    setSelectedDate(day);
                  }}
                  className={cn(
                    "aspect-square rounded-lg lg:rounded-2xl flex flex-col items-center justify-center relative transition-all group border-2",
                    isSelected 
                      ? "bg-indigo-600 border-indigo-600 shadow-lg lg:shadow-xl shadow-indigo-100 dark:shadow-none" 
                      : isToday 
                        ? "bg-white dark:bg-slate-900 border-indigo-100 dark:border-indigo-900/40 text-slate-800 dark:text-slate-100" 
                        : "bg-slate-50/50 dark:bg-slate-800/30 border-transparent hover:border-slate-200 dark:hover:border-slate-700"
                  )}
                >
                  <span className={cn(
                    "text-xs lg:text-sm font-black uppercase tracking-tighter",
                    isSelected ? "text-white" : "text-slate-400 dark:text-slate-500 group-hover:text-slate-800 dark:group-hover:text-slate-200"
                  )}>
                    {format(day, 'd')}
                  </span>
                  
                  {dayEvents.length > 0 && (
                    <div className="mt-0.5 lg:mt-1.5 flex gap-0.5 lg:gap-1 items-center justify-center">
                      {Array.from(new Set(dayEvents.map(e => e.type))).slice(0, 3).map((type, i) => (
                        <div 
                          key={i} 
                          className={cn(
                            "w-0.5 lg:w-1 h-0.5 lg:h-1 rounded-full",
                            isSelected ? "bg-white" : 
                            type === 'task' ? 'bg-indigo-400' :
                            type === 'transaction' ? 'bg-emerald-400' : 'bg-amber-400'
                          )} 
                        />
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Agenda */}
        <div className="space-y-4 lg:space-y-6">
          <div className="bg-slate-900 dark:bg-slate-900 rounded-[1.5rem] lg:rounded-[2.5rem] p-6 lg:p-8 text-white shadow-xl shadow-indigo-100 dark:shadow-none group relative overflow-hidden">
            <h2 className="text-[10px] font-black uppercase tracking-[0.2em] opacity-60">Selected Objective</h2>
            <p className="text-2xl lg:text-3xl font-black tracking-tighter mt-1">
              {selectedDate ? format(selectedDate, 'MMM d') : 'Select Date'}
            </p>
            <div className="flex items-center justify-between mt-4">
               <p className="text-[10px] lg:text-xs font-bold opacity-80">
                 {selectedItems.length} Operations
               </p>
               <button 
                onClick={() => setIsQuickAddOpen(true)}
                className="px-3 py-1.5 bg-indigo-600 text-white rounded-xl text-[9px] font-black uppercase tracking-widest flex items-center gap-2 hover:scale-105 active:scale-95 transition-all shadow-lg shadow-indigo-500/20"
               >
                  <Plus className="w-3 h-3" />
                  Initialize
               </button>
            </div>
            <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-full blur-3xl -mr-16 -mt-16 group-hover:scale-150 transition-transform duration-1000" />
          </div>

          <div className="space-y-4">
            <AnimatePresence mode="popLayout">
              {selectedItems.length > 0 ? (
                selectedItems.map((item: any, idx) => (
                  <motion.div
                    key={`${item.type}-${item.id || idx}`}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-100 dark:border-slate-800 flex items-center gap-4 group hover:shadow-lg transition-all"
                  >
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                      item.type === 'task' ? "bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600" :
                      item.type === 'transaction' ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600" :
                      "bg-amber-50 dark:bg-amber-900/20 text-amber-600"
                    )}>
                      {item.type === 'task' ? <CheckSquare className="w-5 h-5" /> :
                       item.type === 'transaction' ? <Wallet className="w-5 h-5" /> :
                       <Lightbulb className="w-5 h-5" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate group-hover:text-indigo-600 transition-colors">
                        {item.title || item.content || item.category}
                      </p>
                      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 mt-0.5">
                        {item.type} {item.amount ? `• ₹${item.amount}` : ''}
                      </p>
                    </div>
                  </motion.div>
                ))
              ) : (
                <div className="py-20 text-center text-slate-300 dark:text-slate-700">
                  <Plus className="w-10 h-10 mx-auto mb-3 opacity-20" />
                  <p className="text-xs font-black uppercase tracking-widest leading-loose">No Activity Logged<br/>For This Quadrant</p>
                </div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
