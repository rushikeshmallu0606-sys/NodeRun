import React, { useState, useEffect, useRef } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  deleteDoc, 
  doc, 
  orderBy,
  limit,
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useFirebase, handleFirestoreError, OperationType } from './FirebaseProvider';
import { WaterLog, FoodLog } from '../types';
import { moveToTrash } from '../services/trashService';
import { useRealTimeDate } from '../hooks/useRealTimeDate';
import { useTheme } from './ThemeProvider';
import { 
  Droplets, 
  Utensils, 
  Plus, 
  Flame, 
  Trash2, 
  Activity,
  History,
  Bell,
  BellOff,
  Timer,
  Clock
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, parseFirestoreDate } from '../lib/utils';
import { format, startOfDay, endOfDay } from 'date-fns';
import { guessGender, generateHealthTips } from '../services/aiService';
import { NotificationService } from '../services/notificationService';
import { Sparkles, Loader2 } from 'lucide-react';

export default function Health() {
  const { user } = useFirebase();
  const { theme } = useTheme();
  const { date: today } = useRealTimeDate();
  const [waterLogs, setWaterLogs] = useState<WaterLog[]>([]);
  const [foodLogs, setFoodLogs] = useState<FoodLog[]>([]);
  const [mealName, setMealName] = useState('');
  const [calories, setCalories] = useState('');
  const [gender, setGender] = useState<'man' | 'woman'>(() => {
    return (localStorage.getItem('user_gender') as 'man' | 'woman') || 'man';
  });
  const [hasGuessedGender, setHasGuessedGender] = useState(() => {
    return localStorage.getItem('has_guessed_gender') === 'true';
  });
  
  const [healthTips, setHealthTips] = useState<string[]>([]);
  const [isTipsLoading, setIsTipsLoading] = useState(false);

  // Alarms State
  const waterInterval = 120; // Fixed 2-hour interval in minutes
  const [isWaterAlarmOn, setIsWaterAlarmOn] = useState(() => {
    return localStorage.getItem('water_alarm_active') === 'true';
  });
  const [isFoodAlarmOn, setIsFoodAlarmOn] = useState(() => {
    return localStorage.getItem('food_alarm_active') === 'true';
  });

  const [waterTimeLeft, setWaterTimeLeft] = useState<number>(0);
  const lastWaterNotified = useRef<number>(0);
  const lastFoodNotified = useRef<number>(0);
  
  const waterTarget = gender === 'man' ? 5000 : 3000;
  const calorieTarget = 2200;

  useEffect(() => {
    localStorage.setItem('user_gender', gender);
  }, [gender]);

  useEffect(() => {
    localStorage.setItem('has_guessed_gender', hasGuessedGender.toString());
  }, [hasGuessedGender]);

  useEffect(() => {
    const performGuess = async () => {
      if (user && !hasGuessedGender && !localStorage.getItem('user_gender')) {
        const guessed = await guessGender(user.displayName || '', user.email || '');
        setGender(guessed);
        setHasGuessedGender(true);
      }
    };
    performGuess();
  }, [user, hasGuessedGender]);

  useEffect(() => {
    localStorage.setItem('water_alarm_active', isWaterAlarmOn.toString());
    localStorage.setItem('food_alarm_active', isFoodAlarmOn.toString());
  }, [isWaterAlarmOn, isFoodAlarmOn]);

  // Alarms Logic
  useEffect(() => {
    const updateCountdown = () => {
      if (!isWaterAlarmOn || waterLogs.length === 0) {
        setWaterTimeLeft(0);
        return;
      }

      const now = Date.now();
      const lastLog = new Date(waterLogs[0].timestamp).getTime();
      const nextTarget = lastLog + (waterInterval * 60 * 1000);
      const diff = Math.max(0, Math.floor((nextTarget - now) / 1000));
      setWaterTimeLeft(diff);

      if (diff === 0 && (now - lastWaterNotified.current) > 300000) {
        NotificationService.playAlert();
        NotificationService.showBrowserNotification(
          "Hydration Alert",
          "Time to secure liquid assets. Stay hydrated!"
        );
        lastWaterNotified.current = now;
      }
    };

    const intervalId = setInterval(updateCountdown, 1000);
    updateCountdown(); // Initial call
    return () => clearInterval(intervalId);
  }, [isWaterAlarmOn, waterLogs]);

  useEffect(() => {
    const checkFoodAlarm = () => {
      const now = Date.now();

      // Food Alarm Logic
      if (isFoodAlarmOn && foodLogs.length > 0) {
        const lastMeal = new Date(foodLogs[0].timestamp).getTime();
        const nextMealTarget = lastMeal + (4 * 60 * 60 * 1000);
        
        if (now >= nextMealTarget && (now - lastFoodNotified.current) > 300000) {
          NotificationService.playAlert();
          NotificationService.showBrowserNotification(
            "Nutritional Depletion",
            "4 hours since last intake. Energy levels descending. Acquire sustenance."
          );
          lastFoodNotified.current = now;
        }
      }
    };

    const intervalId = setInterval(checkFoodAlarm, 30000);
    return () => clearInterval(intervalId);
  }, [isFoodAlarmOn, foodLogs]);

  useEffect(() => {
    if (!user) return;

    const start = startOfDay(today).toISOString();
    const end = endOfDay(today).toISOString();

    const waterQuery = query(
      collection(db, 'waterLogs'),
      where('userId', '==', user.uid),
      where('timestamp', '>=', start),
      where('timestamp', '<=', end),
      orderBy('timestamp', 'desc')
    );

    const foodQuery = query(
      collection(db, 'foodLogs'),
      where('userId', '==', user.uid),
      where('timestamp', '>=', start),
      where('timestamp', '<=', end),
      orderBy('timestamp', 'desc')
    );

    const unsubWater = onSnapshot(waterQuery, (snapshot) => {
      setWaterLogs(snapshot.docs.map(d => ({ id: d.id, ...d.data() }) as WaterLog));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'waterLogs'));

    const unsubFood = onSnapshot(foodQuery, (snapshot) => {
      setFoodLogs(snapshot.docs.map(d => ({ id: d.id, ...d.data() }) as FoodLog));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'foodLogs'));

    return () => {
      unsubWater();
      unsubFood();
    };
  }, [user, today]);

  const addWater = async (amount: number) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'waterLogs'), {
        amount,
        timestamp: new Date().toISOString(),
        userId: user.uid
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'waterLogs');
    }
  };

  const addFood = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !mealName.trim() || !calories) return;
    try {
      await addDoc(collection(db, 'foodLogs'), {
        name: mealName,
        calories: parseInt(calories),
        timestamp: new Date().toISOString(),
        userId: user.uid
      });
      setMealName('');
      setCalories('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'foodLogs');
    }
  };

  const deleteWater = async (id: string) => {
    try {
      const logToDelete = waterLogs.find(l => l.id === id);
      if (logToDelete) {
        const { id: _, ...data } = logToDelete;
        await moveToTrash('waterLogs', id, data);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `waterLogs/${id}`);
    }
  };

  const deleteFood = async (id: string) => {
    try {
      const logToDelete = foodLogs.find(l => l.id === id);
      if (logToDelete) {
        const { id: _, ...data } = logToDelete;
        await moveToTrash('foodLogs', id, data);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `foodLogs/${id}`);
    }
  };

  const totalWater = waterLogs.reduce((sum, log) => sum + log.amount, 0);
  const totalCalories = foodLogs.reduce((sum, log) => sum + log.calories, 0);
  const waterProgress = Math.min((totalWater / waterTarget) * 100, 100);
  const calorieProgress = Math.min((totalCalories / calorieTarget) * 100, 100);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const fetchTips = async () => {
    if (isTipsLoading) return;
    setIsTipsLoading(true);
    const tips = await generateHealthTips({
      dailyWater: totalWater,
      dailyCalories: totalCalories,
      gender
    });
    setHealthTips(tips);
    setIsTipsLoading(false);
  };

  useEffect(() => {
    if (totalWater > 0 || totalCalories > 0) {
      const timer = setTimeout(fetchTips, 2000);
      return () => clearTimeout(timer);
    }
  }, [gender]);

  return (
    <div className="space-y-6 sm:space-y-8 pb-12 transition-colors duration-300 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight leading-tight italic">Vitality Nexus</h1>
          <p className="text-slate-400 dark:text-slate-500 text-xs sm:text-sm font-medium italic">Operational monitoring of biological sustainability.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="flex p-1 bg-white dark:bg-slate-900 rounded-xl sm:rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm gap-1 transition-all hover:border-slate-200 dark:hover:border-slate-700">
            <button 
              onClick={() => {
                setGender('man');
                setHasGuessedGender(true);
              }}
              className={cn(
                "px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-[9px] sm:text-[10px] font-black uppercase tracking-widest transition-all",
                gender === 'man' ? "bg-indigo-600 text-white shadow-lg shadow-indigo-100 dark:shadow-none" : "text-slate-400 dark:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800"
              )}
            >
              Male (5L)
            </button>
            <button 
              onClick={() => {
                setGender('woman');
                setHasGuessedGender(true);
              }}
              className={cn(
                "px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-[9px] sm:text-[10px] font-black uppercase tracking-widest transition-all",
                gender === 'woman' ? "bg-rose-500 text-white shadow-lg shadow-rose-100 dark:shadow-none" : "text-slate-400 dark:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800"
              )}
            >
              Female (3L)
            </button>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 bg-white dark:bg-slate-900 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl sm:rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm transition-all hover:border-slate-200 dark:hover:border-slate-700">
             <Activity className="w-3.5 h-3.5 sm:w-4 h-4 text-emerald-500 animate-pulse" />
             <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">System Nominal</span>
          </div>
        </div>
      </div>

      {/* AI Health Optimization Protocols */}
      <div className="bg-slate-900 rounded-[2.5rem] p-8 text-white relative overflow-hidden group">
        <div className="relative z-10">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
            <div>
              <div className="flex items-center gap-3 mb-1">
                <div className="p-2 bg-indigo-500 rounded-xl shadow-lg shadow-indigo-500/20">
                  <Sparkles className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-black tracking-tight uppercase">Optimization Protocols</h3>
              </div>
              <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest italic">AI Analysis • Biological Sustainability</p>
            </div>
            <button 
              onClick={fetchTips}
              disabled={isTipsLoading}
              className="px-4 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50 flex items-center gap-2"
            >
              {isTipsLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Activity className="w-3 h-3" />}
              Recalibrate
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {healthTips.length > 0 ? (
              healthTips.map((tip, idx) => (
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.1 }}
                  key={idx} 
                  className="bg-white/5 p-5 rounded-3xl border border-white/5 hover:border-indigo-500/30 transition-all group"
                >
                  <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-3 italic">Protocol {idx + 1}</p>
                  <p className="text-xs font-semibold leading-relaxed text-slate-300 group-hover:text-white transition-colors">{tip}</p>
                </motion.div>
              ))
            ) : (
              [1, 2, 3].map((i) => (
                <div key={i} className="bg-white/5 p-5 rounded-3xl border border-white/5 flex flex-col justify-center gap-3">
                  <div className="h-2 w-16 bg-white/10 rounded-full animate-pulse" />
                  <div className="h-3 w-full bg-white/10 rounded-full animate-pulse" />
                </div>
              ))
            )}
          </div>
        </div>
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-600/10 rounded-full blur-[100px] -mr-32 -mt-32" />
        <div className="absolute bottom-0 left-0 w-64 h-64 bg-indigo-500/10 rounded-full blur-[80px] -ml-32 -mb-32" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
        {/* Hydration Section */}
        <section className="bg-white dark:bg-slate-900 p-6 sm:p-10 rounded-[2rem] sm:rounded-[3.3rem] border border-slate-100 dark:border-slate-800 shadow-sm space-y-8 sm:space-y-10 group transition-all hover:border-blue-100 dark:hover:border-blue-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4 sm:gap-6">
              <div className="w-12 h-12 sm:w-16 sm:h-16 bg-blue-50 dark:bg-blue-900/30 rounded-xl sm:rounded-[1.5rem] flex items-center justify-center transition-transform group-hover:scale-105">
                <Droplets className="w-6 h-6 sm:w-8 sm:h-8 text-blue-500" />
              </div>
              <div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight">Hydration</h3>
                <p className="text-[9px] sm:text-[10px] font-black text-blue-400 dark:text-blue-500 uppercase tracking-widest mt-0.5">Liquid Assets</p>
              </div>
            </div>
            
            {isWaterAlarmOn && waterLogs.length > 0 && (
              <div className={cn(
                "hidden sm:flex flex-col items-center justify-center px-4 py-2 rounded-2xl border transition-all",
                waterTimeLeft === 0 
                  ? "bg-rose-50 dark:bg-rose-900/20 border-rose-100 dark:border-rose-800/30 animate-pulse" 
                  : "bg-blue-50/50 dark:bg-blue-900/10 border-blue-100/50 dark:border-blue-800/30"
              )}>
                <p className={cn(
                  "text-[8px] font-black uppercase tracking-widest leading-none mb-1",
                  waterTimeLeft === 0 ? "text-rose-500" : "text-blue-400"
                )}>
                  {waterTimeLeft === 0 ? "Sync Critical" : "Next Sync In"}
                </p>
                <div className="flex items-center gap-1.5">
                   <Clock className={cn("w-3 h-3", waterTimeLeft === 0 ? "text-rose-500" : "text-blue-500")} />
                   <span className={cn(
                     "text-sm font-mono font-black",
                     waterTimeLeft === 0 ? "text-rose-600 dark:text-rose-400" : "text-blue-600 dark:text-blue-400"
                   )}>
                     {formatTime(waterTimeLeft)}
                   </span>
                </div>
              </div>
            )}

            <div className="flex flex-col items-end gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsWaterAlarmOn(!isWaterAlarmOn)}
                  className={cn(
                    "p-2 rounded-xl border transition-all",
                    isWaterAlarmOn 
                      ? "bg-blue-50 dark:bg-blue-900/20 border-blue-100 dark:border-blue-900/30 text-blue-600 dark:text-blue-400 shadow-sm" 
                      : "bg-slate-50 dark:bg-slate-800 border-transparent text-slate-300 dark:text-slate-700"
                  )}
                  title={isWaterAlarmOn ? "Water Alarm Active" : "Enable Water Alarm"}
                >
                  {isWaterAlarmOn ? <Bell className="w-3.5 h-3.5 animate-bounce" /> : <BellOff className="w-3.5 h-3.5" />}
                </button>
                <div className="text-right">
                  <p className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tighter">{totalWater}<span className="text-xs text-slate-300 dark:text-slate-700 ml-1 font-black">ml</span></p>
                </div>
              </div>
              <p className="text-[8px] sm:text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Target: {waterTarget}ml</p>
            </div>
          </div>

          {isWaterAlarmOn && waterLogs.length > 0 && (
            <div className={cn(
              "sm:hidden flex items-center justify-between px-4 py-3 rounded-2xl border mb-2 transition-all",
              waterTimeLeft === 0 
                ? "bg-rose-50 dark:bg-rose-900/20 border-rose-100 dark:border-rose-800/30 animate-pulse" 
                : "bg-blue-50/50 dark:bg-blue-900/10 border-blue-100/50 dark:border-blue-800/30"
            )}>
               <p className={cn(
                 "text-[9px] font-black uppercase tracking-widest",
                 waterTimeLeft === 0 ? "text-rose-500" : "text-blue-400"
               )}>{waterTimeLeft === 0 ? "Sync Critical" : "Next Sync Countdown"}</p>
               <div className="flex items-center gap-2">
                  <Clock className={cn("w-3 h-3", waterTimeLeft === 0 ? "text-rose-500" : "text-blue-500")} />
                  <span className={cn(
                    "text-xs font-mono font-black",
                    waterTimeLeft === 0 ? "text-rose-600 dark:text-rose-400" : "text-blue-600 dark:text-blue-400"
                  )}>{formatTime(waterTimeLeft)}</span>
               </div>
            </div>
          )}



          <div className="space-y-4">
            <div className="h-4 bg-slate-50 dark:bg-slate-800/50 rounded-full overflow-hidden border border-slate-100 dark:border-slate-800 group">
              <motion.div 
                initial={{ width: 0 }}
                animate={{ width: `${waterProgress}%` }}
                className={cn(
                  "h-full transition-all duration-1000 relative",
                  waterProgress >= 100 ? "bg-emerald-500" : "bg-blue-500"
                )}
              >
                <div className="absolute inset-0 bg-white/20 animate-[pulse_2s_infinite]" />
              </motion.div>
            </div>
            <div className="flex justify-between text-[10px] font-black text-slate-300 dark:text-slate-700 uppercase tracking-widest italic">
              <span>0% Depleted</span>
              <span>100% Saturation</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button 
              type="button"
              onClick={() => addWater(250)}
              className="py-4 sm:py-6 px-4 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-2xl sm:rounded-3xl font-black text-[10px] sm:text-xs uppercase tracking-widest hover:bg-blue-600 dark:hover:bg-blue-600 hover:text-white transition-all active:scale-[0.98] shadow-sm flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" /> 250ml Glass
            </button>
            <button 
              type="button"
              onClick={() => addWater(500)}
              className="py-4 sm:py-6 px-4 bg-blue-600 text-white rounded-2xl sm:rounded-3xl font-black text-[10px] sm:text-xs uppercase tracking-widest hover:bg-blue-700 transition-all active:scale-[0.98] shadow-xl shadow-blue-100 dark:shadow-none flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" /> 500ml Bottle
            </button>
          </div>

          <div className="pt-6 border-t border-slate-50 dark:border-slate-800 space-y-4">
            <h4 className="text-[9px] sm:text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-2">
              <History className="w-3 h-3" /> Procurement Logs
            </h4>
            <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1 custom-scrollbar">
              <AnimatePresence mode="popLayout">
                {waterLogs.map((log) => (
                  <motion.div
                    key={log.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    className="flex items-center justify-between p-3 sm:p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl sm:rounded-2xl group border border-transparent hover:border-blue-100 dark:hover:border-blue-900 hover:bg-white dark:hover:bg-slate-800 transition-all shadow-sm"
                  >
                    <div className="flex items-center gap-3 sm:gap-4">
                      <div className="w-2 h-2 rounded-full bg-blue-400" />
                      <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">{log.amount}ml</span>
                      <span className="text-[9px] sm:text-[10px] text-slate-300 dark:text-slate-600 font-black">{format(new Date(log.timestamp), 'HH:mm')}</span>
                    </div>
                    <button 
                      type="button"
                      onClick={() => deleteWater(log.id!)}
                      className="p-2 sm:opacity-0 sm:group-hover:opacity-100 text-slate-300 dark:text-slate-700 hover:text-rose-500 dark:hover:text-rose-400 transition-all"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
              {waterLogs.length === 0 && <p className="text-[9px] sm:text-[10px] text-slate-300 dark:text-slate-700 font-bold italic text-center py-4">No assets acquired today.</p>}
            </div>
          </div>
        </section>

        {/* Nutrition Section */}
        <section className="bg-white dark:bg-slate-900 p-6 sm:p-10 rounded-[2rem] sm:rounded-[3.3rem] border border-slate-100 dark:border-slate-800 shadow-sm space-y-8 sm:space-y-10 group transition-all hover:border-rose-100 dark:hover:border-rose-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4 sm:gap-6">
              <div className="w-12 h-12 sm:w-16 sm:h-16 bg-rose-50 dark:bg-rose-900/30 rounded-xl sm:rounded-[1.5rem] flex items-center justify-center transition-transform group-hover:scale-105">
                <Flame className="w-6 h-6 sm:w-8 sm:h-8 text-rose-500" />
              </div>
              <div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight">Nutrition</h3>
                <p className="text-[9px] sm:text-[10px] font-black text-rose-400 dark:text-rose-500 uppercase tracking-widest mt-0.5">Energy Monitor</p>
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsFoodAlarmOn(!isFoodAlarmOn)}
                  className={cn(
                    "p-2 rounded-xl border transition-all",
                    isFoodAlarmOn 
                      ? "bg-rose-50 dark:bg-rose-900/20 border-rose-100 dark:border-rose-900/30 text-rose-600 dark:text-rose-400 shadow-sm" 
                      : "bg-slate-50 dark:bg-slate-800 border-transparent text-slate-300 dark:text-slate-700"
                  )}
                  title={isFoodAlarmOn ? "Meal Interval Active" : "Enable Meal Timer"}
                >
                  {isFoodAlarmOn ? <Timer className="w-3.5 h-3.5 animate-pulse text-rose-500" /> : <Timer className="w-3.5 h-3.5" />}
                </button>
                <div className="text-right">
                  <p className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tighter">{totalCalories}<span className="text-xs text-slate-300 dark:text-slate-700 ml-1 font-black">kcal</span></p>
                </div>
              </div>
              <p className="text-[8px] sm:text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Target: {calorieTarget}kcal</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="h-4 bg-slate-50 dark:bg-slate-800/50 rounded-full overflow-hidden border border-slate-100 dark:border-slate-800">
               <motion.div 
                initial={{ width: 0 }}
                animate={{ width: `${calorieProgress}%` }}
                className={cn(
                  "h-full transition-all duration-1000",
                  calorieProgress >= 100 ? "bg-amber-500" : "bg-rose-500"
                )}
              />
            </div>
            <div className="flex justify-between text-[8px] sm:text-[10px] font-black text-slate-300 dark:text-slate-700 uppercase tracking-widest italic">
              <span>Consumed</span>
              <span>Daily Budget</span>
            </div>
          </div>

          <form onSubmit={addFood} className="flex flex-col sm:grid sm:grid-cols-12 gap-3">
             <div className="sm:col-span-7">
               <input 
                required
                type="text"
                value={mealName}
                onChange={(e) => setMealName(e.target.value)}
                placeholder="Meal Description"
                className="w-full px-5 sm:px-6 py-4 sm:py-5 bg-slate-50 dark:bg-slate-800 border-none rounded-xl sm:rounded-2xl font-bold text-slate-800 dark:text-slate-100 focus:ring-4 focus:ring-rose-500/5 placeholder:text-slate-200 dark:placeholder:text-slate-700 text-sm sm:text-base transition-all"
               />
             </div>
             <div className="sm:col-span-3">
               <input 
                required
                type="number"
                value={calories}
                onChange={(e) => setCalories(e.target.value)}
                placeholder="kcal"
                className="w-full px-4 py-4 sm:py-5 bg-slate-50 dark:bg-slate-800 border-none rounded-xl sm:rounded-2xl font-bold text-slate-800 dark:text-slate-100 focus:ring-4 focus:ring-rose-500/5 placeholder:text-slate-200 dark:placeholder:text-slate-700 text-center text-sm sm:text-base font-black transition-all"
               />
             </div>
             <button
              type="submit"
              className="h-14 sm:h-auto sm:col-span-2 bg-rose-600 text-white rounded-xl sm:rounded-2xl flex items-center justify-center hover:bg-rose-700 transition-all active:scale-[0.98] shadow-xl shadow-rose-100 dark:shadow-none"
             >
               <Plus className="w-6 h-6" />
             </button>
          </form>

          <div className="pt-6 border-t border-slate-50 dark:border-slate-800 space-y-4">
            <h4 className="text-[9px] sm:text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-2">
              <Utensils className="w-3 h-3" /> Sustenance Logs
            </h4>
            <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1 custom-scrollbar text-left">
              <AnimatePresence mode="popLayout">
                {foodLogs.map((log) => (
                  <motion.div
                    key={log.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    className="flex items-center justify-between p-3 sm:p-5 bg-slate-50 dark:bg-slate-800/50 rounded-xl sm:rounded-2xl group border border-transparent hover:border-rose-100 dark:hover:border-rose-900 hover:bg-white dark:hover:bg-slate-800 transition-all shadow-sm"
                  >
                    <div className="flex items-center gap-3 sm:gap-5">
                      <div className="p-2 sm:p-3 bg-white dark:bg-slate-900 rounded-lg sm:rounded-xl shadow-sm border border-transparent dark:border-slate-800">
                        <Utensils className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-300 dark:text-slate-600" />
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-xs sm:text-sm font-black text-slate-800 dark:text-slate-100 tracking-tight truncate max-w-[120px] sm:max-w-none">{log.name}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[9px] sm:text-[10px] text-rose-500 font-black uppercase tracking-widest">{log.calories} kcal</span>
                          <span className="hidden sm:inline w-1 h-1 rounded-full bg-slate-200 dark:bg-slate-700" />
                          <span className="text-[9px] sm:text-[10px] text-slate-300 dark:text-slate-600 font-black">{format(new Date(log.timestamp), 'HH:mm')}</span>
                        </div>
                      </div>
                    </div>
                    <button 
                      type="button"
                      onClick={() => deleteFood(log.id!)}
                      className="p-2 sm:opacity-0 sm:group-hover:opacity-100 text-slate-300 dark:text-slate-700 hover:text-rose-500 dark:hover:text-rose-400 transition-all shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
              {foodLogs.length === 0 && <p className="text-[9px] sm:text-[10px] text-slate-300 dark:text-slate-700 font-bold italic text-center py-4">No calories recorded.</p>}
            </div>
          </div>
        </section>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: ${theme === 'dark' ? '#0f172a' : '#f8fafc'};
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: ${theme === 'dark' ? '#334155' : '#e2e8f0'};
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: ${theme === 'dark' ? '#475569' : '#cbd5e1'};
        }
      `}} />
    </div>
  );
}
