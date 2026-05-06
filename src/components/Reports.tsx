import React, { useState, useEffect } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  orderBy,
  limit,
  getDocs,
  Timestamp 
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useFirebase, handleFirestoreError, OperationType } from './FirebaseProvider';
import { 
  ShieldAlert, 
  Zap, 
  BrainCircuit, 
  Heart, 
  TrendingUp, 
  Wallet,
  Sparkles,
  Calendar as CalendarIcon,
  ChevronRight,
  ArrowRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { subDays, startOfDay, endOfDay, format } from 'date-fns';
import { cn } from '../lib/utils';
import { Report, Task, Transaction, FoodLog, WaterLog, Note } from '../types';
import { AIReportService } from '../services/aiReportService';
import Markdown from 'react-markdown';

export default function Reports() {
  const { user } = useFirebase();
  const [reports, setReports] = useState<Report[]>([]);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'reports'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(10)
    );

    const unsubscribe = onSnapshot(q, (s) => {
      setReports(s.docs.map(d => ({ id: d.id, ...d.data() } as Report)));
    });

    return () => unsubscribe();
  }, [user]);

  const generateReport = async () => {
    if (!user) return;
    setIsGenerating(true);

    try {
      const now = new Date();
      const lastWeek = subDays(now, 7);

      // Fetch data for the last 7 days
      const tasksSnap = await getDocs(query(collection(db, 'tasks'), where('userId', '==', user.uid)));
      const transSnap = await getDocs(query(collection(db, 'transactions'), where('userId', '==', user.uid)));
      const notesSnap = await getDocs(query(collection(db, 'notes'), where('userId', '==', user.uid)));
      const waterSnap = await getDocs(query(collection(db, 'waterLogs'), where('userId', '==', user.uid)));
      const foodSnap = await getDocs(query(collection(db, 'foodLogs'), where('userId', '==', user.uid)));

      const filterByDate = (items: any[], dateField: string) => {
        return items.filter(item => {
          const date = new Date(item[dateField]);
          return date >= lastWeek && date <= now;
        });
      };

      const tasks = filterByDate(tasksSnap.docs.map(d => d.data()), 'dueDate');
      const transactions = filterByDate(transSnap.docs.map(d => d.data()), 'date');
      const ideas = filterByDate(notesSnap.docs.map(d => d.data()), 'createdAt');
      const water = filterByDate(waterSnap.docs.map(d => d.data()), 'timestamp');
      const food = filterByDate(foodSnap.docs.map(d => d.data()), 'timestamp');

      const reportData = await AIReportService.generateWeeklyReport(user.uid, { start: lastWeek, end: now }, {
        tasks: tasks as Task[],
        transactions: transactions as Transaction[],
        health: { food: food as FoodLog[], water: water as WaterLog[] },
        ideas: ideas as Note[]
      });

      await addDoc(collection(db, 'reports'), {
        ...reportData,
        userId: user.uid,
        createdAt: new Date().toISOString()
      });

      setIsGenerating(false);
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'reports');
      setIsGenerating(false);
    }
  };

  const currentReport = selectedReport || reports[0];

  return (
    <div className="space-y-8 pb-32">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-3xl font-black text-slate-800 dark:text-white tracking-tight uppercase">Strategic Intel</h1>
          <p className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-1">Weekly Performance Analysis</p>
        </div>
        <button
          onClick={generateReport}
          disabled={isGenerating}
          className={cn(
            "flex items-center justify-center gap-3 px-8 py-4 bg-indigo-600 text-white rounded-[2rem] font-black text-xs uppercase tracking-widest transition-all shadow-xl shadow-indigo-100 dark:shadow-none hover:-translate-y-1 active:scale-95 disabled:opacity-50",
            isGenerating && "animate-pulse"
          )}
        >
          {isGenerating ? <Sparkles className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {isGenerating ? 'Synthesizing...' : 'Generate Weekly Intelligence'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Sidebar: Past Reports (Horizontal on Mobile) */}
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-white/50 dark:bg-slate-900/50 backdrop-blur-md rounded-3xl p-4 lg:p-6 border border-slate-100 dark:border-slate-800">
            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500 mb-4 lg:mb-6">Historical Archive</h3>
            <div className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-x-visible pb-2 lg:pb-0 scrollbar-hide">
              {reports.map((report) => (
                <button
                  key={report.id}
                  onClick={() => setSelectedReport(report)}
                  className={cn(
                    "min-w-[140px] lg:w-full text-left p-3 lg:p-4 rounded-xl lg:rounded-2xl transition-all border shrink-0",
                    (selectedReport?.id === report.id || (!selectedReport && reports[0]?.id === report.id))
                      ? "bg-indigo-600 border-indigo-600 shadow-lg shadow-indigo-100 dark:shadow-none"
                      : "bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 hover:border-slate-200 dark:hover:border-slate-700"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className={cn(
                      "text-[9px] lg:text-[10px] font-black uppercase tracking-tighter",
                      (selectedReport?.id === report.id || (!selectedReport && reports[0]?.id === report.id)) ? "text-white" : "text-slate-400 dark:text-slate-500"
                    )}>
                      {format(new Date(report.startDate), 'MMM d')} - {format(new Date(report.endDate), 'MMM d')}
                    </span>
                    <ChevronRight className={cn(
                      "hidden lg:block w-3 h-3",
                      (selectedReport?.id === report.id || (!selectedReport && reports[0]?.id === report.id)) ? "text-white" : "text-slate-300"
                    )} />
                  </div>
                  <p className={cn(
                    "text-[10px] lg:text-xs font-bold truncate mt-1",
                    (selectedReport?.id === report.id || (!selectedReport && reports[0]?.id === report.id)) ? "text-indigo-100" : "text-slate-700 dark:text-slate-300"
                  )}>
                    {report.summary.slice(0, 30)}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Main Report View */}
        <div className="lg:col-span-9 space-y-4 lg:space-y-8">
          {currentReport ? (
            <>
              {/* Summary Hero */}
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white dark:bg-slate-900 rounded-[2rem] lg:rounded-[3rem] p-6 lg:p-10 shadow-sm border border-slate-100 dark:border-slate-800 relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-50 dark:bg-indigo-900/10 rounded-full blur-3xl -mr-20 -mt-20 opacity-50" />
                <div className="relative z-10 flex lg:flex-row flex-col gap-6 lg:gap-8">
                  <div className="flex-1 space-y-4 lg:space-y-6">
                    <div className="flex items-center gap-3">
                      <div className="px-3 py-1 bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 rounded-full text-[9px] lg:text-[10px] font-black uppercase tracking-widest border border-indigo-200 dark:border-indigo-900">
                        Operational Summary
                      </div>
                      <div className="text-[9px] lg:text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                        {format(new Date(currentReport.createdAt), 'MMMM d, yyyy')}
                      </div>
                    </div>
                    <h2 className="text-2xl lg:text-4xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                      {currentReport.summary}
                    </h2>
                  </div>
                  <div className="grid grid-cols-2 gap-3 lg:gap-4 shrink-0">
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-4 lg:p-6 rounded-[1.5rem] lg:rounded-[2rem] border border-slate-100 dark:border-slate-800 min-w-[120px] lg:min-w-[140px] flex flex-col items-center justify-center text-center">
                       <p className="text-[8px] lg:text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">Health Score</p>
                       <p className="text-2xl lg:text-4xl font-black text-rose-500 tracking-tighter">{currentReport.metrics.healthScore}%</p>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-4 lg:p-6 rounded-[1.5rem] lg:rounded-[2rem] border border-slate-100 dark:border-slate-800 min-w-[120px] lg:min-w-[140px] flex flex-col items-center justify-center text-center">
                       <p className="text-[8px] lg:text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">Savings Impact</p>
                       <p className="text-2xl lg:text-4xl font-black text-emerald-500 tracking-tighter">₹{currentReport.metrics.totalSavings}</p>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Bento Grid Sections */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-8">
                {/* Work Done */}
                <motion.div 
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="bg-white dark:bg-slate-900 p-6 lg:p-8 rounded-[1.5rem] lg:rounded-[2.5rem] border border-slate-100 dark:border-slate-800"
                >
                  <div className="w-10 h-10 lg:w-12 lg:h-12 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 rounded-xl lg:rounded-2xl flex items-center justify-center mb-4 lg:mb-6">
                    <Zap className="w-5 h-5 lg:w-6 lg:h-6" />
                  </div>
                  <h3 className="text-base lg:text-lg font-black tracking-tight text-slate-800 dark:text-white uppercase mb-3 lg:mb-4">Tactical Execution</h3>
                  <div className="text-xs lg:text-sm text-slate-500 dark:text-slate-400 leading-relaxed markdown-report">
                    <Markdown>{currentReport.workDone}</Markdown>
                  </div>
                </motion.div>

                {/* Health Summary */}
                <motion.div 
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="bg-white dark:bg-slate-900 p-6 lg:p-8 rounded-[1.5rem] lg:rounded-[2.5rem] border border-slate-100 dark:border-slate-800"
                >
                  <div className="w-10 h-10 lg:w-12 lg:h-12 bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 rounded-xl lg:rounded-2xl flex items-center justify-center mb-4 lg:mb-6">
                    <Heart className="w-5 h-5 lg:w-6 lg:h-6" />
                  </div>
                  <h3 className="text-base lg:text-lg font-black tracking-tight text-slate-800 dark:text-white uppercase mb-3 lg:mb-4">Vitals & Resilience</h3>
                  <div className="text-xs lg:text-sm text-slate-500 dark:text-slate-400 leading-relaxed markdown-report">
                    <Markdown>{currentReport.healthSummary}</Markdown>
                  </div>
                </motion.div>

                {/* Knowledge Gained */}
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white dark:bg-slate-900 p-6 lg:p-8 rounded-[1.5rem] lg:rounded-[2.5rem] border border-slate-100 dark:border-slate-800 col-span-1 md:col-span-2"
                >
                  <div className="w-10 h-10 lg:w-12 lg:h-12 bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 rounded-xl lg:rounded-2xl flex items-center justify-center mb-4 lg:mb-6">
                    <BrainCircuit className="w-5 h-5 lg:w-6 lg:h-6" />
                  </div>
                  <h3 className="text-base lg:text-lg font-black tracking-tight text-slate-800 dark:text-white uppercase mb-3 lg:mb-4">Knowledge Mastery</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-8">
                     <div className="text-xs lg:text-sm text-slate-500 dark:text-slate-400 leading-relaxed markdown-report">
                        <p className="text-[9px] lg:text-[10px] font-black uppercase text-slate-400 mb-2">Intel Processed</p>
                        <Markdown>{currentReport.knowledgeGained}</Markdown>
                     </div>
                     <div className="text-xs lg:text-sm text-slate-500 dark:text-slate-400 leading-relaxed markdown-report lg:border-l border-slate-100 dark:border-slate-800 lg:pl-8">
                         <p className="text-[9px] lg:text-[10px] font-black uppercase text-slate-400 mb-2 lg:mt-0 mt-4">Creative Surplus</p>
                        <Markdown>{currentReport.ideasSummary}</Markdown>
                     </div>
                  </div>
                </motion.div>

                {/* Financial Advice - Full Width */}
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-slate-900 text-white p-8 lg:p-12 rounded-[2rem] lg:rounded-[3.5rem] col-span-1 md:col-span-2 shadow-2xl relative overflow-hidden"
                >
                  <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-emerald-600/10 rounded-full blur-3xl -mb-32 -mr-32" />
                  <div className="relative z-10">
                    <div className="w-12 h-12 lg:w-16 lg:h-16 bg-white/10 backdrop-blur-md rounded-xl lg:rounded-[2rem] flex items-center justify-center mb-6 lg:mb-8">
                      <Wallet className="w-6 h-6 lg:w-8 lg:h-8 text-emerald-400" />
                    </div>
                    <h3 className="text-2xl lg:text-3xl font-black tracking-tight uppercase mb-6 lg:mb-8">Financial Strategy</h3>
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-12">
                      <div className="lg:col-span-2 text-base lg:text-lg font-medium leading-relaxed opacity-90 markdown-report">
                        <Markdown>{currentReport.financialAdvice}</Markdown>
                      </div>
                      <div className="space-y-4 lg:space-y-6">
                        <div className="p-4 lg:p-6 bg-white/5 rounded-2xl lg:rounded-3xl border border-white/10">
                          <p className="text-[10px] lg:text-[11px] font-black uppercase tracking-widest text-emerald-400 mb-2">Next Milestone</p>
                          <p className="text-xs lg:text-sm font-bold opacity-80">Reduce elective expenditures by 15% to increase portfolio allocation.</p>
                        </div>
                        <div className="p-4 lg:p-6 bg-white/5 rounded-2xl lg:rounded-3xl border border-white/10">
                          <p className="text-[10px] lg:text-[11px] font-black uppercase tracking-widest text-indigo-400 mb-2">Quick Action</p>
                          <p className="text-xs lg:text-sm font-bold opacity-80">Audit "Subscription" categories for redundant operational overhead.</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              </div>
            </>
          ) : (
            <div className="h-[60vh] flex flex-col items-center justify-center text-center p-12 bg-white dark:bg-slate-900 rounded-[3rem] border border-slate-100 dark:border-slate-800">
               <div className="w-24 h-24 bg-slate-50 dark:bg-slate-800 rounded-full flex items-center justify-center mb-8">
                  <ShieldAlert className="w-12 h-12 text-slate-200 dark:text-slate-700" />
               </div>
               <h2 className="text-2xl font-black text-slate-800 dark:text-white uppercase tracking-tight">System Ready for Synthesis</h2>
               <p className="text-slate-500 dark:text-slate-400 mt-3 max-w-md mx-auto">
                 Historical reports will appear here once generated. Trigger your first weekly intelligence report to begin data analysis.
               </p>
               <button 
                  onClick={generateReport}
                  className="mt-10 px-10 py-5 bg-indigo-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-xl shadow-indigo-100 dark:shadow-none"
               >
                  Initiate First Run
               </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
