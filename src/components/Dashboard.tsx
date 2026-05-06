import React, { useState, useEffect } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useFirebase, handleFirestoreError, OperationType } from './FirebaseProvider';
import { 
  CheckSquare, 
  Wallet, 
  ArrowRight,
  Newspaper,
  Trophy,
  Activity,
  Zap,
  Sparkles,
  ChevronRight,
  Flame
} from 'lucide-react';
import { motion } from 'motion/react';
import { cn, formatCurrency } from '../lib/utils';
import { startOfMonth, endOfMonth, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { useRealTimeDate } from '../hooks/useRealTimeDate';
import { useTheme } from './ThemeProvider';
import { generateMorningBriefing } from '../services/aiService';
import { 
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar
} from 'recharts';

export default function Dashboard({ onNavigate }: { onNavigate: (view: string) => void }) {
  const { profile, user } = useFirebase();
  const { theme } = useTheme();
  const { date: currentDay } = useRealTimeDate();
  const [taskCount, setTaskCount] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [totalTasks, setTotalTasks] = useState(0);
  const [balance, setBalance] = useState(0);
  const [dailyWater, setDailyWater] = useState(0);
  const [dailyCalories, setDailyCalories] = useState(0);
  const [briefing, setBriefing] = useState<string>('');
  const [isBriefingLoading, setIsBriefingLoading] = useState(false);

  useEffect(() => {
    if (!user || briefing) return;
    
    const fetchBriefing = async () => {
      setIsBriefingLoading(true);
      const msg = await generateMorningBriefing({
        taskCount,
        balance,
        dailyWater,
        dailyCalories,
        completedCount
      });
      setBriefing(msg);
      setIsBriefingLoading(false);
    };

    if (totalTasks > 0) { // Wait for some data to be loaded
      fetchBriefing();
    }
  }, [user, taskCount, balance, dailyWater, dailyCalories, completedCount, totalTasks, briefing]);

  useEffect(() => {
    if (!user) return;

    // Active Tasks Count
    const unsubTasks = onSnapshot(
      query(collection(db, 'tasks'), where('userId', '==', user.uid), where('completed', '==', false)), 
      (s) => setTaskCount(s.size),
      (error) => handleFirestoreError(error, OperationType.LIST, 'tasks')
    );

    // Global Operational Metrics
    const unsubAllTasks = onSnapshot(
      query(collection(db, 'tasks'), where('userId', '==', user.uid)),
      (s) => {
        setTotalTasks(s.size);
        setCompletedCount(s.docs.filter(d => d.data().completed === true).length);
      }
    );

    // Finances (Monthly Balance)
    const unsubFinances = onSnapshot(
      query(collection(db, 'transactions'), where('userId', '==', user.uid)), 
      (s) => {
        const start = startOfMonth(currentDay);
        const end = endOfMonth(currentDay);
        const monthly = s.docs.filter(d => {
          const dateStr = d.data().date;
          if (!dateStr) return false;
          try {
            return isWithinInterval(new Date(dateStr), { start, end });
          } catch (e) {
            return false;
          }
        });
        const inc = monthly.filter(d => d.data().type === 'income').reduce((acc, d) => acc + (d.data().amount || 0), 0);
        const exp = monthly.filter(d => d.data().type === 'expense').reduce((acc, d) => acc + (d.data().amount || 0), 0);
        setBalance(inc - exp);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'transactions')
    );

    // Health (Today's metrics)
    const start = startOfDay(currentDay).toISOString();
    const end = endOfDay(currentDay).toISOString();
    
    const unsubWater = onSnapshot(
      query(collection(db, 'waterLogs'), where('userId', '==', user.uid), where('timestamp', '>=', start), where('timestamp', '<=', end)),
      (s) => setDailyWater(s.docs.reduce((sum, d) => sum + (d.data().amount || 0), 0))
    );

    const unsubFood = onSnapshot(
      query(collection(db, 'foodLogs'), where('userId', '==', user.uid), where('timestamp', '>=', start), where('timestamp', '<=', end)),
      (s) => setDailyCalories(s.docs.reduce((sum, d) => sum + (d.data().calories || 0), 0))
    );

    return () => {
      unsubTasks();
      unsubAllTasks();
      unsubFinances();
      unsubWater();
      unsubFood();
    };
  }, [user, currentDay]);

  const level = profile?.level || 1;
  const xp = profile?.xp || 0;
  const xpForNext = level * 1000;
  const xpProgress = (xp / xpForNext) * 100;

  const successRate = totalTasks > 0 ? (completedCount / totalTasks) * 100 : 100;

  const radarData = [
    { subject: 'Finance', A: Math.min(150, Math.max(20, (balance / 5000) * 100 + 50)), fullMark: 150 },
    { subject: 'Health', A: Math.min(150, (dailyWater / 2000) * 100), fullMark: 150 },
    { subject: 'Productivity', A: Math.min(150, successRate), fullMark: 150 },
    { subject: 'Focus', A: level * 5 + 50, fullMark: 150 },
    { subject: 'Growth', A: level * 10 + 20, fullMark: 150 },
  ];

  const cards = [
    { id: 'tasks', label: 'Active Tasks', value: taskCount.toString(), icon: CheckSquare, color: 'bg-blue-500', trend: 'Execution Mode' },
    { id: 'finances', label: 'Monthly balance', value: formatCurrency(balance), icon: Wallet, color: 'bg-emerald-500', trend: balance >= 0 ? 'Surplus' : 'Deficit' },
    { id: 'health', label: 'Bio Vitals', value: `${dailyWater}ml / ${dailyCalories}kcal`, icon: Activity, color: 'bg-indigo-500', trend: 'Cellular Sync' },
  ];

  return (
    <div className="space-y-6 sm:space-y-8 pb-12 transition-colors duration-300">
      {/* Top Banner: Rank & XP */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-8 flex flex-col sm:flex-row items-start sm:items-center gap-6 bg-white dark:bg-slate-900 p-6 rounded-[2rem] tactical-border relative overflow-hidden">
          <div className="absolute top-0 left-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-3xl -ml-16 -mt-16" />
          
          <div className="relative shrink-0">
             <div className="w-16 h-16 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-xl shadow-indigo-200 dark:shadow-none">
                <Trophy className="w-8 h-8" />
             </div>
             <div className="absolute -bottom-2 -right-2 bg-emerald-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full border-2 border-white dark:border-slate-900 shadow-sm">
                LVL {level}
             </div>
          </div>

          <div className="flex-1 w-full space-y-3">
             <div className="flex justify-between items-end">
                <div>
                   <h1 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight leading-none capitalize">
                      {profile?.displayName?.split(' ')[0] || 'Commander'}
                   </h1>
                   <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-1">Status: Elite Operator</p>
                </div>
                <div className="text-right">
                   <p className="text-[10px] font-black text-indigo-500 dark:text-indigo-400 uppercase tracking-widest leading-none mb-1">{Math.round(xpProgress)}% to Level {level + 1}</p>
                   <p className="text-[9px] font-bold text-slate-400 leading-none">{xp} / {xpForNext} XP</p>
                </div>
             </div>
             <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${xpProgress}%` }}
                  className="h-full bg-indigo-600 relative overflow-hidden"
                >
                   <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-[shimmer_2s_infinite] translate-x-[-100%]" />
                </motion.div>
             </div>
          </div>
        </div>

        <div className="lg:col-span-4 flex items-center justify-between gap-4 bg-slate-900 dark:bg-indigo-950 p-6 rounded-[2rem] text-white overflow-hidden relative group cursor-pointer" onClick={() => onNavigate('tasks')}>
           <div className="relative z-10">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-400 mb-1">Optimal Protocol</p>
              <h3 className="text-lg font-black tracking-tight leading-tight">Focus Mode</h3>
              <p className="text-[10px] font-bold opacity-60 mt-1 max-w-[140px]">Silence noise. Execute high-priority targets.</p>
           </div>
           <div className="relative z-10 w-12 h-12 bg-white/10 rounded-2xl flex items-center justify-center group-hover:scale-110 group-hover:bg-indigo-500 transition-all duration-500 shadow-lg">
              <Zap className="w-6 h-6 text-indigo-400 group-hover:text-white" />
           </div>
           <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/20 rounded-full blur-3xl opacity-50 -mr-16 -mt-16 group-hover:scale-150 transition-transform duration-1000" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((card) => (
          <motion.button
            key={card.id}
            whileHover={{ y: -4 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onNavigate(card.id)}
            className="p-5 bg-white dark:bg-slate-900 rounded-3xl tactical-border hover:shadow-xl hover:border-indigo-100 dark:hover:border-indigo-900 transition-all text-left flex flex-col justify-between h-[160px] group relative overflow-hidden"
          >
            <div className="flex items-center justify-between">
               <div className={cn("p-2 rounded-xl text-white shadow-sm", card.color)}>
                  <card.icon className="w-5 h-5" />
               </div>
               <ArrowRight className="w-4 h-4 text-slate-200 dark:text-slate-700 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-1 transition-all" />
            </div>
            <div>
               <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">{card.label}</p>
               <h3 className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tighter truncate leading-tight">{card.value}</h3>
               <p className={cn(
                 "text-[9px] font-black uppercase tracking-tight mt-2 flex items-center gap-1",
                 card.id === 'finances' && balance < 0 ? "text-rose-500" : "text-emerald-500"
               )}>
                 <span className="w-1 h-1 rounded-full bg-current" />
                 {card.trend}
               </p>
            </div>
            <div className="absolute bottom-0 left-0 w-full h-1 bg-slate-50 dark:bg-slate-800 group-hover:bg-indigo-600/10 transition-colors" />
          </motion.button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 flex flex-col gap-8">
           <div className="bg-slate-900 rounded-[2.5rem] p-8 text-white relative overflow-hidden group cursor-pointer flex-1" onClick={() => onNavigate('news')}>
              <div className="relative z-10 flex flex-col h-full justify-between min-h-[220px]">
                 <div className="w-12 h-12 bg-white/10 rounded-2xl flex items-center justify-center mb-6">
                    <Sparkles className="w-6 h-6 text-indigo-400" />
                 </div>
                 <div>
                    <h3 className="text-3xl font-black tracking-tight leading-none uppercase mb-2">Daily<br />Intelligence</h3>
                    <div className="min-h-[40px]">
                      {isBriefingLoading ? (
                        <div className="flex gap-1 items-center">
                          <span className="w-1 h-1 bg-indigo-400 rounded-full animate-bounce" />
                          <span className="w-1 h-1 bg-indigo-400 rounded-full animate-bounce [animation-delay:0.2s]" />
                          <span className="w-1 h-1 bg-indigo-400 rounded-full animate-bounce [animation-delay:0.4s]" />
                        </div>
                      ) : (
                        <p className="text-xs font-medium opacity-60 leading-relaxed italic text-indigo-200">
                          "{briefing || "Data synchronization complete. Operational readiness at optimal levels."}"
                        </p>
                      )}
                    </div>
                    <button className="mt-6 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-indigo-400 group-hover:text-white transition-colors">
                       Full Briefing <ChevronRight className="w-3 h-3" />
                    </button>
                 </div>
              </div>
              <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-600/20 rounded-full blur-3xl -mr-20 -mt-20 group-hover:scale-125 transition-transform duration-1000" />
           </div>
        </div>

        <div className="lg:col-span-4 space-y-8">
          <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] p-8 tactical-border relative overflow-hidden">
             <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-8">Balance Matrix</h3>
             <div className="h-[240px] w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                   <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                      <PolarGrid stroke={theme === 'dark' ? '#334155' : '#e2e8f0'} strokeWidth={1} />
                      <PolarAngleAxis 
                         dataKey="subject" 
                         tick={{fontSize: 9, fontWeight: 900, fill: theme === 'dark' ? '#94a3b8' : '#64748b'}} 
                      />
                      <Radar
                         name="Pulse"
                         dataKey="A"
                         stroke="#6366f1"
                         strokeWidth={2}
                         fill="#6366f1"
                         fillOpacity={0.3}
                      />
                   </RadarChart>
                </ResponsiveContainer>
             </div>
             <div className="mt-8 flex items-center justify-center gap-4">
                <div className="text-center">
                   <p className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tighter">A+</p>
                   <p className="text-[9px] font-black uppercase tracking-widest text-emerald-500">Operational Rating</p>
                </div>
             </div>
          </div>

          <div className="bg-indigo-600 rounded-[2.5rem] p-8 text-white shadow-xl shadow-indigo-100 dark:shadow-none relative overflow-hidden">
             <div className="relative z-10">
                <div className="flex items-center gap-2 mb-4">
                   <Flame className="w-4 h-4 text-orange-400 animate-bounce" />
                   <span className="text-[10px] font-black uppercase tracking-widest text-indigo-200">Global Challenge</span>
                </div>
                <h3 className="text-2xl font-black tracking-tight uppercase leading-tight mb-4">3 Day Growth Streak</h3>
                <p className="text-[10px] font-bold opacity-80 leading-relaxed uppercase tracking-widest">Complete 5 tasks tomorrow to achieve 'Elite' status.</p>
                <div className="mt-8 grid grid-cols-7 gap-2">
                   {Array.from({ length: 7 }).map((_, i) => (
                     <div key={i} className={cn("h-1 rounded-full", i < 3 ? "bg-orange-400" : "bg-white/20")} />
                   ))}
                </div>
             </div>
             <div className="absolute -bottom-8 -right-8 w-40 h-40 bg-white/5 rounded-full z-0" />
          </div>
        </div>
      </div>
    </div>
  );
}
