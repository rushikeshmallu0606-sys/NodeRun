/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { FirebaseProvider, useFirebase, handleFirestoreError, OperationType } from './components/FirebaseProvider';
import { ThemeProvider, useTheme } from './components/ThemeProvider';
import { 
  collection, 
  query, 
  where, 
  onSnapshot,
  doc,
  updateDoc
} from 'firebase/firestore';
import { db, signInWithGoogle, logout } from './lib/firebase';
import { 
  Moon,
  Sun,
  LayoutDashboard, 
  CheckSquare, 
  Wallet, 
  ShoppingBasket, 
  Lightbulb, 
  LogOut, 
  Plus,
  Menu,
  Bell,
  Newspaper,
  Volume2,
  Clock,
  Activity,
  History,
  BrainCircuit,
  Zap
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';
import Dashboard from './components/Dashboard';
import Tasks from './components/Tasks';
import Finances from './components/Finances';
import Groceries from './components/Groceries';
import Ideas from './components/Ideas';
import News from './components/News';
import Health from './components/Health';
import RecycleBin from './components/RecycleBin';
import Calendar from './components/Calendar';
import Reports from './components/Reports';
import FocusMode from './components/FocusMode';
import CommandPalette from './components/CommandPalette';
import { Task } from './types';
import { NotificationService } from './services/notificationService';

type View = 'dashboard' | 'calendar' | 'reports' | 'tasks' | 'finances' | 'groceries' | 'ideas' | 'news' | 'health' | 'recycle-bin';

function AppContent() {
  const { user, profile, loading } = useFirebase();
  const { theme, toggleTheme } = useTheme();
  const [activeView, setActiveView] = useState<View>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [activeAlarm, setActiveAlarm] = useState<Task | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<{ id: string, title: string, message: string, time: Date, read: boolean }[]>([]);
  const [dismissedAlarms, setDismissedAlarms] = useState<Set<string>>(new Set());
  const [alertsEnabled, setAlertsEnabled] = useState(false);

  useEffect(() => {
    // Check if user has already granted permission
    if (("Notification" in window) && Notification.permission === 'granted') {
      setAlertsEnabled(true);
    }
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Focus Mode (Alt+F)
      if (e.altKey && e.key === 'f') {
        setIsFocusMode(prev => !prev);
      }
      // Command Palette (Ctrl+K or Cmd+K)
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Track notifications
  useEffect(() => {
    if (activeAlarm) {
      const exists = notifications.some(n => n.id === activeAlarm.id);
      if (!exists) {
        setNotifications(prev => [
          {
            id: activeAlarm.id!,
            title: 'Mission Alert',
            message: activeAlarm.title,
            time: new Date(),
            read: false
          },
          ...prev
        ].slice(0, 10)); // Keep last 10
      }
    }
  }, [activeAlarm]);

  const handleGlobalAdd = () => {
    // If we have a view with an add modal, we could potentially trigger it here
    // For now, let's navigate to the most relevant view or show a menu
    if (activeView === 'dashboard') {
      setActiveView('tasks');
    }
    // Alternatively, we could trigger a global search/add
  };

  // Listen to tasks for reminders
  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'tasks'),
      where('userId', '==', user.uid),
      where('completed', '==', false)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setTasks(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Task)));
    });

    return () => unsubscribe();
  }, [user]);

  // Periodic alarm check
  useEffect(() => {
    if (!user || tasks.length === 0) return;

    const interval = setInterval(() => {
      const now = new Date();
      tasks.forEach(task => {
        if (task.reminderAt && !task.notified && !dismissedAlarms.has(task.id!)) {
          const reminderTime = new Date(task.reminderAt);
          // Trigger alarm if it's past reminder time but not older than 30 minutes
          if (now >= reminderTime && (now.getTime() - reminderTime.getTime() < 30 * 60 * 1000)) {
            setActiveAlarm(task);
            if (alertsEnabled) {
              NotificationService.playAlert();
              NotificationService.showBrowserNotification("Mission Critical", `Objective: ${task.title}`);
            }
          }
        }
      });
    }, 5000);

    return () => clearInterval(interval);
  }, [user, tasks, dismissedAlarms, alertsEnabled]);

  const dismissAlarm = async (taskId: string) => {
    setDismissedAlarms(prev => new Set(prev).add(taskId));
    setActiveAlarm(null);
    NotificationService.stopAlert();
    try {
      await updateDoc(doc(db, 'tasks', taskId), { notified: true });
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `tasks/${taskId}`);
    }
  };

  const handleEnableAlerts = async () => {
    NotificationService.init();
    const granted = await NotificationService.requestPermission();
    if (granted) {
      setAlertsEnabled(true);
      NotificationService.playAlert();
    }
  };

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-gray-50">
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
          className="w-10 h-10 border-4 border-gray-200 border-t-black rounded-full"
        />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-gray-50 px-4">
        <div className="max-w-md w-full text-center space-y-8">
          <div className="space-y-6 mb-12">
            <div className="w-24 h-24 bg-indigo-600 rounded-[2.8rem] flex items-center justify-center mx-auto shadow-2xl shadow-indigo-100 dark:shadow-none transition-transform hover:scale-105 duration-500 group">
               <motion.svg 
                 viewBox="0 0 24 24" 
                 className="w-12 h-12 text-white fill-none stroke-current stroke-[2.5]" 
                 strokeLinecap="round" 
                 strokeLinejoin="round"
               >
                  <motion.path 
                    d="M7 19V5" 
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.8, ease: "easeInOut" }}
                  />
                  <motion.path 
                    d="M7 5L17 19" 
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.8, delay: 0.4, ease: "easeInOut" }}
                  />
                  <motion.path 
                    d="M17 19V5" 
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.8, delay: 0.8, ease: "easeInOut" }}
                  />
               </motion.svg>
            </div>
            <div className="flex flex-col items-center">
              <h1 className="text-5xl sm:text-7xl font-light tracking-tighter text-slate-400 uppercase leading-none">Node<span className="font-black text-slate-900 dark:text-white">Run</span></h1>
              <div className="h-1 w-12 bg-indigo-600 mt-4 rounded-full" />
            </div>
            <p className="text-slate-500 text-lg font-medium max-w-sm mx-auto leading-relaxed">The mission-critical command center for your high-performance life.</p>
          </div>
          <button
            onClick={signInWithGoogle}
            className="w-full flex items-center justify-center gap-3 bg-white border border-gray-200 py-4 px-6 rounded-xl shadow-sm hover:shadow-md transition-all font-medium text-gray-700"
          >
            <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/pwa_google_main_logo.svg" className="w-5 h-5" alt="Google" referrerPolicy="no-referrer" />
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'calendar', label: 'Timeline', icon: Clock },
    { id: 'reports', label: 'Strategic Intel', icon: BrainCircuit },
    { id: 'news', label: 'Global News', icon: Newspaper },
    { id: 'tasks', label: 'Tasks', icon: CheckSquare },
    { id: 'finances', label: 'Finances', icon: Wallet },
    { id: 'groceries', label: 'Groceries', icon: ShoppingBasket },
    { id: 'ideas', label: 'Ideas', icon: Lightbulb },
    { id: 'health', label: 'Health', icon: Activity },
    { id: 'recycle-bin', label: 'Trash', icon: History },
  ];

  const renderView = () => {
    switch (activeView) {
      case 'dashboard': return <Dashboard onNavigate={(view) => setActiveView(view as View)} />;
      case 'calendar': return <Calendar />;
      case 'reports': return <Reports />;
      case 'news': return <News />;
      case 'tasks': return <Tasks />;
      case 'finances': return <Finances />;
      case 'groceries': return <Groceries />;
      case 'ideas': return <Ideas />;
      case 'health': return <Health />;
      case 'recycle-bin': return <RecycleBin />;
      default: return <Dashboard onNavigate={(view) => setActiveView(view as View)} />;
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F3F6] dark:bg-slate-950 flex font-sans overflow-hidden text-slate-800 dark:text-slate-100 transition-colors duration-300">
      <AnimatePresence>
        {isFocusMode && <FocusMode onClose={() => setIsFocusMode(false)} />}
      </AnimatePresence>

      <CommandPalette 
        isOpen={isCommandPaletteOpen} 
        onClose={() => setIsCommandPaletteOpen(false)} 
        onNavigate={(view) => setActiveView(view as View)}
      />

      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-slate-900/20 backdrop-blur-sm z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar - Geometric Balance: w-20 or w-64, using white bg */}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-all duration-300 transform lg:relative lg:translate-x-0",
        isSidebarOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="p-8 flex items-center gap-3 group cursor-pointer" onClick={() => setActiveView('dashboard')}>
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-200 dark:shadow-none shrink-0 group-hover:rotate-6 transition-transform">
            <motion.svg 
              viewBox="0 0 24 24" 
              className="w-5 h-5 text-white fill-none stroke-current stroke-[3]" 
              strokeLinecap="round" 
              strokeLinejoin="round"
            >
              <motion.path 
                d="M7 19V5" 
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.6 }}
              />
              <motion.path 
                d="M7 5L17 19" 
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.6, delay: 0.2 }}
              />
              <motion.path 
                d="M17 19V5" 
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.6, delay: 0.4 }}
              />
            </motion.svg>
          </div>
          <div className="flex items-center tracking-tighter">
            <span className="font-light text-xl text-slate-400 dark:text-slate-500 uppercase leading-none">Node</span>
            <span className="font-black text-xl text-slate-900 dark:text-white uppercase leading-none ml-0.5">Run</span>
          </div>
        </div>

        <nav className="flex-1 px-4 space-y-2 mt-4">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setActiveView(item.id as View);
                setIsSidebarOpen(false);
              }}
              className={cn(
                "group w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all relative overflow-hidden",
                activeView === item.id 
                  ? "bg-indigo-600 text-white shadow-xl shadow-indigo-100 dark:shadow-none" 
                  : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-800 dark:hover:text-slate-100"
              )}
            >
              {activeView === item.id && (
                <motion.div 
                  layoutId="activeNav"
                  className="absolute inset-0 bg-indigo-600 -z-10"
                  transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                />
              )}
              <item.icon className={cn("w-5 h-5 shrink-0 transition-colors", activeView === item.id ? "text-white" : "text-slate-300 dark:text-slate-600 group-hover:text-indigo-500")} />
              {item.label}
            </button>
          ))}
          <button
            onClick={() => setIsFocusMode(true)}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold text-slate-400 dark:text-slate-500 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 hover:text-indigo-600 transition-all border border-dashed border-slate-100 dark:border-slate-800 mt-4"
          >
            <Activity className="w-5 h-5 text-indigo-400" />
            Deep Focus
          </button>
        </nav>

        <div className="p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <img 
                src={profile?.photoURL} 
                className="w-10 h-10 rounded-full border-2 border-indigo-100 dark:border-slate-800 shadow-sm transition-all hover:border-indigo-400 cursor-pointer" 
                alt="Avatar"
                referrerPolicy="no-referrer"
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">{profile?.displayName?.split(' ')[0]}</p>
                <div className="flex items-center gap-1">
                   <div className="w-2 h-2 bg-emerald-500 rounded-full" />
                   <p className="text-[9px] font-black uppercase text-slate-400">LVL {profile?.level || 1}</p>
                </div>
              </div>
              <button 
                onClick={logout}
                className="p-2 text-slate-300 dark:text-slate-600 hover:text-rose-500 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
            
            <div className="flex items-center justify-between px-2 py-2 bg-white dark:bg-slate-800 rounded-lg border border-slate-100 dark:border-slate-700 text-[9px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">
               <div className="flex items-center gap-1.5">
                  <Clock className="w-3 h-3 text-indigo-400 dark:text-indigo-500" />
                  <span>Pulse Sync</span>
               </div>
               <span className="text-slate-800 dark:text-slate-300">{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden pb-20 lg:pb-0">
        {/* Header */}
        <header className="h-16 lg:h-20 bg-white/50 dark:bg-slate-900/50 backdrop-blur-md border-b border-slate-100 dark:border-slate-800 flex items-center justify-between px-4 lg:px-8 sticky top-0 z-30 transition-colors duration-300">
          <div className="flex items-center gap-2 lg:gap-4">
            <button 
              onClick={() => setIsSidebarOpen(true)}
              className="lg:hidden p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-base lg:text-lg font-bold text-slate-800 dark:text-slate-100 capitalize tracking-tight">{activeView.replace('-', ' & ')}</h2>
              <p className="text-[9px] lg:text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none mt-0.5 lg:mt-1">Overview</p>
            </div>
          </div>
          <div className="flex items-center gap-2 lg:gap-4">
            <button
               onClick={() => setIsFocusMode(true)}
               className="hidden sm:flex items-center gap-2 px-3 py-2 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 text-[10px] font-black uppercase tracking-widest rounded-xl border border-indigo-100 dark:border-indigo-900/40 hover:bg-indigo-100 transition-all"
            >
               <Zap className="w-3 h-3" />
               Deep Focus
            </button>
            <button 
              onClick={handleEnableAlerts}
              className={cn(
                "p-2 lg:p-2.5 rounded-xl border transition-all",
                alertsEnabled 
                  ? "bg-emerald-50 dark:bg-emerald-900/20 border-emerald-100 dark:border-emerald-900/30 text-emerald-600 dark:text-emerald-400" 
                  : "text-slate-400 dark:text-slate-500 border-transparent hover:bg-white dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-300"
              )}
              title={alertsEnabled ? "Audio Alerts Active" : "Enable Audio Alerts"}
            >
              <Volume2 className={cn("w-4 h-4 lg:w-5 lg:h-5", alertsEnabled && "animate-pulse")} />
            </button>
            <button 
              onClick={toggleTheme}
              className="p-2 lg:p-2.5 text-slate-400 dark:text-slate-500 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-300 rounded-xl border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-all"
              aria-label="Toggle Theme"
            >
              {theme === 'light' ? <Moon className="w-4 h-4 lg:w-5 lg:h-5" /> : <Sun className="w-4 h-4 lg:w-5 lg:h-5" />}
            </button>
            <div className="hidden sm:block h-8 w-[1px] bg-slate-200 dark:bg-slate-800 mx-1"></div>
            <button 
              onClick={handleGlobalAdd}
              className="hidden sm:flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-xl hover:bg-indigo-700 shadow-lg shadow-indigo-100 dark:shadow-none transition-all hover:-translate-y-0.5"
            >
              <Plus className="w-4 h-4" />
              New Entry
            </button>
            <div className="h-8 w-[1px] bg-slate-200 dark:bg-slate-800 lg:mx-1"></div>
            <div className="relative">
              <button 
                onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
                className={cn(
                  "p-2 lg:p-2.5 text-slate-400 dark:text-slate-500 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-300 rounded-xl border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-all relative",
                  isNotificationsOpen && "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                )}
              >
                <Bell className="w-4 h-4 lg:w-5 lg:h-5" />
                {notifications.some(n => !n.read) && (
                  <span className="absolute top-2 lg:top-2.5 right-2 lg:right-2.5 w-2 h-2 bg-rose-500 rounded-full border-2 border-white dark:border-slate-800"></span>
                )}
              </button>

              <AnimatePresence>
                {isNotificationsOpen && (
                  <>
                    <div 
                      className="fixed inset-0 z-40" 
                      onClick={() => setIsNotificationsOpen(false)} 
                    />
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-100 dark:border-slate-800 z-50 overflow-hidden"
                    >
                      <div className="p-4 border-b border-slate-50 dark:border-slate-800 flex items-center justify-between">
                        <h3 className="text-xs font-black uppercase tracking-widest text-slate-800 dark:text-slate-200">Operational Alerts</h3>
                        <button 
                          onClick={() => setNotifications(prev => prev.map(n => ({ ...n, read: true })))}
                          className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          Clear All
                        </button>
                      </div>
                      <div className="max-h-[400px] overflow-y-auto">
                        {notifications.length > 0 ? (
                          notifications.map((n) => (
                            <div 
                              key={n.id} 
                              className={cn(
                                "p-4 border-b border-slate-50 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer",
                                !n.read && "bg-indigo-50/30 dark:bg-indigo-900/10"
                              )}
                              onClick={() => {
                                setNotifications(prev => prev.map(notif => notif.id === n.id ? { ...notif, read: true } : notif));
                                setActiveView('tasks');
                                setIsNotificationsOpen(false);
                              }}
                            >
                              <div className="flex items-start gap-3">
                                <div className="w-8 h-8 bg-indigo-100 dark:bg-indigo-900/30 rounded-lg flex items-center justify-center shrink-0">
                                  <Bell className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">{n.title}</p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">{n.message}</p>
                                  <p className="text-[9px] text-slate-400 dark:text-slate-500 mt-1 uppercase font-black tracking-tighter">
                                    {n.time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </p>
                                </div>
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="p-10 text-center text-slate-300 dark:text-slate-700">
                            <Bell className="w-8 h-8 mx-auto mb-2 opacity-20" />
                            <p className="text-[10px] font-black uppercase tracking-widest">No Alerts Pending</p>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* View Content */}
        <div className="flex-1 overflow-y-auto p-4 lg:p-8 scroll-smooth">
          <div className="max-w-7xl mx-auto">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeView}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                {renderView()}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 lg:hidden bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border-t border-slate-100 dark:border-slate-800 px-6 py-4 z-40 flex items-center justify-between">
        {navItems.filter(i => ['dashboard', 'calendar', 'reports', 'tasks', 'health'].includes(i.id)).map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveView(item.id as View)}
            className={cn(
              "p-2 rounded-2xl transition-all flex flex-col items-center gap-1",
              activeView === item.id 
                ? "text-indigo-600 dark:text-indigo-400" 
                : "text-slate-400 dark:text-slate-500"
            )}
          >
            <item.icon className={cn("w-5 h-5", activeView === item.id && "scale-110")} />
            <span className="text-[8px] font-black uppercase tracking-widest">{item.label.split(' ')[0]}</span>
          </button>
        ))}
        <button 
          onClick={() => setIsFocusMode(true)}
          className="p-2 text-indigo-400 flex flex-col items-center gap-1"
        >
          <Zap className="w-5 h-5" />
          <span className="text-[8px] font-black uppercase tracking-widest">Focus</span>
        </button>
        <button 
          onClick={() => setIsSidebarOpen(true)}
          className="p-2 text-slate-400 dark:text-slate-500 flex flex-col items-center gap-1"
        >
          <Menu className="w-5 h-5" />
          <span className="text-[8px] font-black uppercase tracking-widest">More</span>
        </button>
      </nav>

      {/* Global Alarm Overlay */}
      <AnimatePresence>
        {activeAlarm && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-xl z-[200]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 50 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 50 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-white dark:bg-slate-900 rounded-[3rem] shadow-2xl z-[201] overflow-hidden border border-indigo-100 dark:border-indigo-900"
            >
              <div className="bg-indigo-600 p-12 flex flex-col items-center text-center space-y-6 relative overflow-hidden">
                <motion.div 
                  animate={{ 
                    scale: [1, 1.2, 1],
                    rotate: [0, 10, -10, 0]
                  }}
                  transition={{ duration: 0.5, repeat: Infinity }}
                  className="w-20 h-20 bg-white/20 backdrop-blur-md rounded-3xl flex items-center justify-center relative z-10"
                >
                  <Bell className="w-10 h-10 text-white" />
                </motion.div>
                <div className="space-y-2 relative z-10">
                  <h2 className="text-white text-3xl font-black tracking-tight uppercase">Operational Alert</h2>
                  <p className="text-indigo-100 text-[10px] font-black uppercase tracking-[0.3em]">Objective Threshold Reached</p>
                </div>
                {/* Background pulse effect */}
                <div className="absolute inset-0 bg-indigo-500 animate-pulse opacity-50" />
              </div>

              <div className="p-10 space-y-8">
                <div className="space-y-3">
                  <h3 className="text-2xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight leading-tight">{activeAlarm.title}</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 font-medium leading-relaxed">{activeAlarm.description || "No brief provided."}</p>
                </div>

                <div className="flex gap-4">
                  <button
                    onClick={() => dismissAlarm(activeAlarm.id!)}
                    className="flex-1 py-5 bg-indigo-600 text-white font-black rounded-2xl hover:bg-indigo-700 shadow-2xl shadow-indigo-100 dark:shadow-none transition-all active:scale-[0.98] uppercase tracking-widest text-xs flex items-center justify-center gap-3"
                  >
                    <CheckSquare className="w-4 h-4" />
                    Objective Secured
                  </button>
                  <button
                    onClick={() => setActiveAlarm(null)}
                    className="py-5 px-8 bg-slate-50 dark:bg-slate-800 text-slate-400 dark:text-slate-500 font-black rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-700 transition-all active:scale-[0.98] uppercase tracking-widest text-xs"
                  >
                    Standby
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <FirebaseProvider>
        <AppContent />
        <SpeedInsights />
      </FirebaseProvider>
    </ThemeProvider>
  );
}
