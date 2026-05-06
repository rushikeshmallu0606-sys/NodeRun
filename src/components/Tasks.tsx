import React, { useState, useEffect } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  serverTimestamp,
  orderBy
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useFirebase, handleFirestoreError, OperationType } from './FirebaseProvider';
import { useTheme } from './ThemeProvider';
import { Task, Priority } from '../types';
import { moveToTrash } from '../services/trashService';
import { 
  Plus, 
  Search, 
  Filter, 
  MoreVertical, 
  Calendar, 
  Flag, 
  CheckCircle2, 
  Circle, 
  Clock,
  Share2,
  Trash2,
  CheckSquare,
  Bell,
  Activity,
  Sparkles,
  Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format, addHours } from 'date-fns';
import { cn, parseFirestoreDate } from '../lib/utils';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { generateSubtasks } from '../services/aiService';

import { NotificationService } from '../services/notificationService';

export default function Tasks() {
  const { user, profile } = useFirebase();
  const { theme } = useTheme();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPriority, setFilterPriority] = useState<Priority | 'all'>('all');
  const [now, setNow] = useState(new Date());

  // Update current time every minute for real-time status monitoring
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  // New task form state
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPriority, setNewPriority] = useState<Priority>('medium');
  const [newDueDate, setNewDueDate] = useState(format(addHours(new Date(), 1), "yyyy-MM-dd'T'HH:mm"));
  const [newReminder, setNewReminder] = useState(true);
  const [isAiLoading, setIsAiLoading] = useState(false);

  // Edit task form state
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPriority, setEditPriority] = useState<Priority>('medium');
  const [editDueDate, setEditDueDate] = useState('');
  const [editReminder, setEditReminder] = useState(true);

  const handleAiBreakdown = async (isEdit: boolean = false) => {
    const title = isEdit ? editTitle : newTitle;
    const desc = isEdit ? editDesc : newDesc;
    
    if (!title.trim()) return;

    // 1. Immediately "erase" the existing breakdown in the UI to show refreshing state
    const cleanerDesc = desc.split('\n\nStrategic Breakdown:')[0].trim();
    if (isEdit) {
      setEditDesc(cleanerDesc);
    } else {
      setNewDesc(cleanerDesc);
    }

    setIsAiLoading(true);
    try {
      // 2. Send only the CLEAN description (no old AI text) to Gemini for fresh context
      const subtasks = await generateSubtasks(title, cleanerDesc);
      if (subtasks.length > 0) {
        const formattedSubtasks = subtasks.map(s => `• ${s}`).join('\n');
        const breakdown = `\n\nStrategic Breakdown:\n${formattedSubtasks}`;
        
        // 3. Re-append the fresh breakdown
        const finalDesc = cleanerDesc ? `${cleanerDesc}${breakdown}` : `Strategic Breakdown:\n${formattedSubtasks}`;

        if (isEdit) {
          setEditDesc(finalDesc);
        } else {
          setNewDesc(finalDesc);
        }
      }
    } finally {
      setIsAiLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return;

    // Listen for tasks where user is owner OR collaborator
    // Note: This requires two separate queries or a complex 'in' query if sharedWith is used.
    // For simplicity, we start with owner only.
    const q = query(
      collection(db, 'tasks'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const taskList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Task[];
      setTasks(taskList);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'tasks');
    });

    return () => unsubscribe();
  }, [user]);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newTitle.trim()) return;

    try {
      await addDoc(collection(db, 'tasks'), {
        title: newTitle,
        description: newDesc,
        priority: newPriority,
        dueDate: new Date(newDueDate).toISOString(),
        reminderAt: newReminder ? new Date(newDueDate).toISOString() : null,
        completed: false,
        userId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        sharedWith: []
      });
      setIsAddModalOpen(false);
      setNewTitle('');
      setNewDesc('');
      setNewReminder(true);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'tasks');
    }
  };

  const openEditModal = (task: Task) => {
    setEditingTask(task);
    setEditTitle(task.title);
    setEditDesc(task.description || '');
    setEditPriority(task.priority);
    setEditDueDate(format(parseFirestoreDate(task.dueDate), "yyyy-MM-dd'T'HH:mm"));
    setEditReminder(!!task.reminderAt);
    setIsEditModalOpen(true);
  };

  const handleUpdateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingTask?.id || !editTitle.trim()) return;

    try {
      await updateDoc(doc(db, 'tasks', editingTask.id), {
        title: editTitle,
        description: editDesc,
        priority: editPriority,
        dueDate: new Date(editDueDate).toISOString(),
        reminderAt: editReminder ? new Date(editDueDate).toISOString() : null,
        updatedAt: serverTimestamp()
      });
      setIsEditModalOpen(false);
      setEditingTask(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `tasks/${editingTask.id}`);
    }
  };

  const toggleComplete = async (task: Task) => {
    if (!task.id || !user) return;
    try {
      const newCompleted = !task.completed;
      await updateDoc(doc(db, 'tasks', task.id), {
        completed: newCompleted,
        updatedAt: serverTimestamp()
      });

      // Award XP on completion
      if (newCompleted) {
        const xpToAdd = task.priority === 'high' ? 50 : task.priority === 'medium' ? 30 : 10;
        const currentXp = profile?.xp || 0;
        const currentLevel = profile?.level || 1;
        const newXp = currentXp + xpToAdd;
        
        // Level up logic: next level at level * 1000 XP
        const xpForNextLevel = currentLevel * 1000;
        let finalLevel = currentLevel;
        let finalXp = newXp;

        if (finalXp >= xpForNextLevel) {
          finalLevel += 1;
          finalXp = finalXp - xpForNextLevel;
          // Play a sound or notification for level up
          NotificationService.notify('Level Up!', `You've reached level ${finalLevel}. Status: Enhanced.`);
        }

        const userDocRef = doc(db, 'users', user.uid);
        await updateDoc(userDocRef, {
          xp: finalXp,
          level: finalLevel,
          updatedAt: serverTimestamp()
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `tasks/${task.id}`);
    }
  };

  const deleteTask = async (taskId: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent potentially triggering other clicks
    if (!taskId) return;
    
    try {
      const taskToDelete = tasks.find(t => t.id === taskId);
      if (taskToDelete) {
        const { id, ...data } = taskToDelete;
        await moveToTrash('tasks', taskId, data);
      }
    } catch (error) {
      console.error('Delete failed:', error);
      handleFirestoreError(error, OperationType.DELETE, `tasks/${taskId}`);
    }
  };

  const filteredTasks = tasks.filter(t => {
    const matchesSearch = t.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                         t.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesPriority = filterPriority === 'all' || t.priority === filterPriority;
    return matchesSearch && matchesPriority;
  });

  const completedCount = tasks.filter(t => t.completed).length;
  const totalCount = tasks.length;
  const completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  
  const hasOverdue = tasks.some(t => !t.completed && parseFirestoreDate(t.dueDate) < now);
  const highPriorityPending = tasks.filter(t => !t.completed && t.priority === 'high').length;

  const chartData = [
    { name: 'Completed', value: completedCount, color: '#10b981' },
    { name: 'Remaining', value: totalCount - completedCount, color: '#e5e7eb' },
  ];

  const priorityColors = {
    high: 'text-rose-600 bg-rose-50',
    medium: 'text-orange-600 bg-orange-50',
    low: 'text-slate-500 bg-slate-100'
  };

  return (
    <div className="space-y-8 transition-colors duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight leading-tight">Task Force</h1>
          <p className="text-slate-400 dark:text-slate-500 text-sm font-medium italic">Strategize and execute your daily objectives.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className={cn(
            "flex items-center gap-2 sm:gap-3 bg-white dark:bg-slate-900 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl sm:rounded-2xl border transition-all shadow-sm",
            hasOverdue ? "border-rose-100 dark:border-rose-900 shadow-lg shadow-rose-100/50 dark:shadow-none" : "border-slate-100 dark:border-slate-800 hover:border-slate-200 dark:hover:border-slate-700"
          )}>
            <Activity className={cn(
              "w-3.5 h-3.5 sm:w-4 h-4", 
              hasOverdue ? "text-rose-500 animate-[pulse_1.5s_infinite]" : 
              highPriorityPending > 0 ? "text-amber-500 animate-pulse" : 
              "text-emerald-500"
            )} />
            <span className={cn(
              "text-[9px] sm:text-[10px] font-black uppercase tracking-widest transition-colors",
              hasOverdue ? "text-rose-500" : 
              highPriorityPending > 0 ? "text-amber-500" : 
              "text-slate-400 dark:text-slate-500"
            )}>
              {hasOverdue ? "Execution failure" : highPriorityPending > 0 ? "High Alert" : "System Nominal"}
            </span>
          </div>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center justify-center gap-2 bg-indigo-600 text-white px-6 py-3 rounded-2xl transition-all hover:bg-indigo-700 shadow-xl shadow-indigo-100 dark:shadow-none active:scale-[0.98]"
          >
            <Plus className="w-5 h-5" />
            <span className="font-extrabold text-sm uppercase tracking-widest">New Mission</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Progress Card */}
        <div className="lg:col-span-1 p-8 bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col items-center">
          <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-6 self-start">Execution Rate</h3>
          <div className="relative w-40 h-40">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  innerRadius={65}
                  outerRadius={80}
                  paddingAngle={8}
                  dataKey="value"
                  startAngle={90}
                  endAngle={450}
                >
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={index === 0 ? '#4f46e5' : (theme === 'dark' ? '#1e293b' : '#f1f5f9')} stroke="none" />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-black text-slate-800 dark:text-slate-100 tracking-tighter">{completionRate}%</span>
              <span className="text-[10px] text-indigo-400 dark:text-indigo-500 uppercase font-black tracking-widest">Cleared</span>
            </div>
          </div>
          <div className="mt-8 w-full space-y-3">
            <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest">
              <span className="text-slate-400 dark:text-slate-500">Objectives Met</span>
              <span className="text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30 px-2 py-0.5 rounded-full">{completedCount}</span>
            </div>
            <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest">
              <span className="text-slate-400 dark:text-slate-500">Total Deployments</span>
              <span className="text-slate-800 dark:text-slate-200">{totalCount}</span>
            </div>
          </div>
        </div>

        {/* Task List */}
        <div className="lg:col-span-3 space-y-6">
          {/* Alerts / Notifications */}
          <AnimatePresence>
            {hasOverdue && (
              <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="bg-rose-50 dark:bg-rose-900/20 border border-rose-100 dark:border-rose-900/30 p-4 rounded-3xl flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-rose-100 dark:bg-rose-900/50 rounded-xl flex items-center justify-center shrink-0">
                    <Activity className="w-5 h-5 text-rose-600 dark:text-rose-400 animate-pulse" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-rose-800 dark:text-rose-100 uppercase tracking-tight">Breach Detected: Operational Failure</h4>
                    <p className="text-[10px] text-rose-600 dark:text-rose-400 font-bold">One or more execution slots have elapsed without completion.</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[9px] font-black bg-rose-600 text-white px-2 py-0.5 rounded-full animate-pulse">Critical</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex gap-3">
            <div className="flex-1 relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 dark:text-slate-600" />
              <input
                type="text"
                placeholder="Search objectives..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-6 py-4 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500/5 transition-all text-sm font-medium shadow-sm text-slate-800 dark:text-slate-100"
              />
            </div>
            <select
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value as any)}
              className="px-6 py-4 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl focus:outline-none text-[10px] font-black uppercase tracking-widest shadow-sm appearance-none text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Levels</option>
              <option value="high">Critical</option>
              <option value="medium">Standard</option>
              <option value="low">Low Priority</option>
            </select>
          </div>

          <div className="space-y-3">
            <AnimatePresence initial={false}>
              {filteredTasks.length > 0 ? (
                filteredTasks.map((task) => (
                  <motion.div
                    key={task.id}
                    layout
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    className={cn(
                      "p-5 bg-white dark:bg-slate-900 tactical-border rounded-2xl flex items-center gap-5 transition-all group hover:border-indigo-100 dark:hover:border-indigo-900/50 hover:shadow-md",
                      task.completed && "opacity-60 bg-slate-50/50 dark:bg-slate-800/20"
                    )}
                  >
                    <button 
                      onClick={() => toggleComplete(task)}
                      className={cn(
                        "shrink-0 w-8 h-8 rounded-xl flex items-center justify-center transition-all",
                        task.completed 
                          ? "bg-indigo-600 text-white shadow-lg shadow-indigo-100 dark:shadow-none" 
                          : "bg-slate-50 dark:bg-slate-800 text-slate-300 dark:text-slate-600 hover:text-indigo-600 dark:hover:text-indigo-400"
                      )}
                    >
                      {task.completed ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>
                    
                    <div className="flex-1 min-w-0">
                      {task.reminderAt && !task.completed && parseFirestoreDate(task.dueDate) < now && (
                        <div className="inline-flex items-center gap-1.5 bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest mb-1.5 animate-pulse">
                          <Activity className="w-2.5 h-2.5" />
                          System Breach
                        </div>
                      )}
                      <div className="flex items-center gap-3">
                        <h3 className={cn(
                          "text-base font-bold text-slate-800 dark:text-slate-100 truncate tracking-tight transition-all",
                          task.completed && "line-through text-slate-400 dark:text-slate-500"
                        )}>
                          {task.title}
                        </h3>
                        <span className={cn(
                          "text-[9px] px-2 py-0.5 rounded font-black uppercase tracking-widest",
                          task.priority === 'high' ? 'text-rose-600 bg-rose-50 dark:bg-rose-900/30 dark:text-rose-400' :
                          task.priority === 'medium' ? 'text-orange-600 bg-orange-50 dark:bg-orange-900/30 dark:text-orange-400' :
                          'text-slate-500 bg-slate-100 dark:bg-slate-800 dark:text-slate-400'
                        )}>
                          {task.priority === 'high' ? 'critical' : task.priority}
                        </span>
                        {task.reminderAt && (
                          <Bell className="w-3 h-3 text-indigo-500 animate-pulse" />
                        )}
                      </div>
                      <div className="flex items-center gap-4 mt-2 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-tight">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3 h-3 text-slate-300 dark:text-slate-700" />
                          <span>{format(parseFirestoreDate(task.dueDate), 'MMM d, h:mm a')}</span>
                        </div>
                        {task.description && (
                          <div className="flex items-center gap-1.5 max-w-xs truncate">
                            <Clock className="w-3 h-3 text-slate-300 dark:text-slate-700" />
                            <p className="normal-case font-medium">{task.description}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModal(task);
                        }}
                        className="p-2 bg-slate-50 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 rounded-xl text-slate-400 dark:text-slate-600 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                        title="Edit objective"
                      >
                        <Activity className="w-4 h-4" /> {/* Using Activity as a pen replacement if pen isn't imported, but wait, let's use another icon */}
                      </button>
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          // Share Logic
                          if (navigator.share) {
                            navigator.share({
                              title: task.title,
                              text: task.description,
                              url: window.location.href,
                            }).catch(console.error);
                          } else {
                            alert('Sharing not supported on this browser.');
                          }
                        }}
                        className="p-2 bg-slate-50 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 rounded-xl text-slate-400 dark:text-slate-600 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                      <button 
                        aria-label="Delete task"
                        title="Delete task"
                        onClick={(e) => deleteTask(task.id!, e)}
                        className="p-2 bg-slate-50 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-xl text-slate-400 dark:text-slate-600 hover:text-rose-500 dark:hover:text-rose-400 transition-colors opacity-100"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </motion.div>
                ))
              ) : (
                <div className="py-24 text-center bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800">
                  <div className="w-16 h-16 bg-slate-50 dark:bg-slate-800 rounded-2xl flex items-center justify-center mx-auto mb-4 rotate-3">
                    <CheckSquare className="w-8 h-8 text-slate-200 dark:text-slate-700" />
                  </div>
                  <p className="text-slate-400 dark:text-slate-600 text-[10px] font-black uppercase tracking-widest">No active deployments found</p>
                </div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Edit Task Modal */}
      <AnimatePresence>
        {isEditModalOpen && editingTask && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsEditModalOpen(false)}
              className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[100]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl z-[101] overflow-hidden border border-transparent dark:border-slate-800"
            >
              <form onSubmit={handleUpdateTask} className="p-8 space-y-8">
                <div className="flex items-center justify-between">
                   <div>
                    <h2 className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight">Edit Mission</h2>
                    <p className="text-[10px] font-black text-indigo-400 dark:text-indigo-500 uppercase tracking-widest mt-1">Refining Objective</p>
                   </div>
                  <button 
                    type="button" 
                    onClick={() => setIsEditModalOpen(false)}
                    className="p-3 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-2xl transition-all text-slate-400 dark:text-slate-500"
                  >
                    <Plus className="w-5 h-5 rotate-45" />
                  </button>
                </div>

                <div className="space-y-5">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Objective Title</label>
                    <input
                      required
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full px-5 py-4 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500/10 font-bold text-slate-800 dark:text-slate-100 transition-all"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between pl-1">
                      <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Operational Brief</label>
                      <button
                        type="button"
                        onClick={() => handleAiBreakdown(true)}
                        disabled={isAiLoading || !editTitle.trim()}
                        className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 disabled:opacity-50 transition-all"
                      >
                        {isAiLoading ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        Smart Breakdown
                      </button>
                    </div>
                    <textarea
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      rows={3}
                      className="w-full px-5 py-4 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500/10 resize-none font-medium text-slate-600 dark:text-slate-300 transition-all"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Execution Slot</label>
                      <input
                        type="datetime-local"
                        value={editDueDate}
                        onChange={(e) => setEditDueDate(e.target.value)}
                        className="w-full px-5 py-3 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl text-[11px] font-black uppercase text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500/10 transition-all cursor-pointer"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Priority Level</label>
                      <div className="flex p-1 bg-slate-50 dark:bg-slate-800 rounded-2xl gap-1">
                        {(['low', 'medium', 'high'] as Priority[]).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setEditPriority(p)}
                            className={cn(
                              "flex-1 py-2 text-[9px] font-black rounded-xl uppercase tracking-tighter transition-all",
                              editPriority === p 
                                ? "bg-white dark:bg-slate-700 shadow-md text-indigo-600 dark:text-indigo-400" 
                                : "text-slate-400 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-400"
                            )}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className={cn(
                    "flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl transition-all border border-transparent",
                    new Date(editDueDate).getTime() < (now.getTime() - 60000) ? "opacity-40 grayscale pointer-events-none" : "hover:border-indigo-100 dark:hover:border-indigo-900/50"
                  )}>
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "w-10 h-10 rounded-xl flex items-center justify-center transition-all",
                        editReminder ? "bg-indigo-600 text-white shadow-lg shadow-indigo-100 dark:shadow-none" : "bg-white dark:bg-slate-700 text-slate-300 dark:text-slate-600"
                      )}>
                        <Bell className={cn("w-5 h-5", editReminder && "animate-pulse")} />
                      </div>
                      <div>
                        <p className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-tight">Operational Alert</p>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium lowercase">
                          {new Date(editDueDate).getTime() < (now.getTime() - 60000) ? "Invalid: Time elapsed" : "Trigger alarm at execution time"}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditReminder(!editReminder)}
                      className={cn(
                        "w-12 h-6 rounded-full transition-all relative",
                        editReminder ? "bg-indigo-600" : "bg-slate-200 dark:bg-slate-700"
                      )}
                    >
                      <motion.div
                        animate={{ x: editReminder ? 26 : 2 }}
                        className="absolute top-1 w-4 h-4 rounded-full bg-white dark:bg-slate-300 shadow-sm"
                      />
                    </button>
                  </div>
                </div>

                <div className="flex gap-3 pt-4">
                  <button
                    type="submit"
                    className="w-full py-5 bg-indigo-600 text-white font-black rounded-2xl hover:bg-indigo-700 shadow-2xl shadow-indigo-100 dark:shadow-none transition-all active:scale-[0.98] uppercase tracking-widest text-xs"
                  >
                    Update Objective
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Add Task Modal */}
      <AnimatePresence>
        {isAddModalOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAddModalOpen(false)}
              className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[100]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl z-[101] overflow-hidden border border-transparent dark:border-slate-800"
            >
              <form onSubmit={handleAddTask} className="p-8 space-y-8">
                <div className="flex items-center justify-between">
                   <div>
                    <h2 className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight">New Mission</h2>
                    <p className="text-[10px] font-black text-indigo-400 dark:text-indigo-500 uppercase tracking-widest mt-1">Direct Assignment</p>
                   </div>
                  <button 
                    type="button" 
                    onClick={() => setIsAddModalOpen(false)}
                    className="p-3 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-2xl transition-all text-slate-400 dark:text-slate-500"
                  >
                    <Plus className="w-5 h-5 rotate-45" />
                  </button>
                </div>

                <div className="space-y-5">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Objective Title</label>
                    <input
                      required
                      autoFocus
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="What needs to be done?"
                      className="w-full px-5 py-4 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500/10 font-bold text-slate-800 dark:text-slate-100 placeholder:text-slate-300 dark:placeholder:text-slate-700 transition-all"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between pl-1">
                      <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Operational Brief</label>
                      <button
                        type="button"
                        onClick={() => handleAiBreakdown(false)}
                        disabled={isAiLoading || !newTitle.trim()}
                        className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 disabled:opacity-50 transition-all"
                      >
                        {isAiLoading ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        Smart Breakdown
                      </button>
                    </div>
                    <textarea
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      placeholder="Add some details..."
                      rows={3}
                      className="w-full px-5 py-4 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500/10 resize-none font-medium text-slate-600 dark:text-slate-300 placeholder:text-slate-300 dark:placeholder:text-slate-700 transition-all"
                    />
                  </div>

                  {/* Due Date & Operational Alert */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Execution Slot</label>
                      <input
                        type="datetime-local"
                        value={newDueDate}
                        onChange={(e) => setNewDueDate(e.target.value)}
                        className="w-full px-5 py-3 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl text-[11px] font-black uppercase text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500/10 transition-all cursor-pointer"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Priority Level</label>
                      <div className="flex p-1 bg-slate-50 dark:bg-slate-800 rounded-2xl gap-1">
                        {(['low', 'medium', 'high'] as Priority[]).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setNewPriority(p)}
                            className={cn(
                              "flex-1 py-2 text-[9px] font-black rounded-xl uppercase tracking-tighter transition-all",
                              newPriority === p 
                                ? "bg-white dark:bg-slate-700 shadow-md text-indigo-600 dark:text-indigo-400" 
                                : "text-slate-400 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-400"
                            )}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className={cn(
                    "flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl transition-all border border-transparent",
                    new Date(newDueDate).getTime() < (now.getTime() - 60000) ? "opacity-40 grayscale pointer-events-none" : "hover:border-indigo-100 dark:hover:border-indigo-900/50"
                  )}>
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "w-10 h-10 rounded-xl flex items-center justify-center transition-all",
                        newReminder ? "bg-indigo-600 text-white shadow-lg shadow-indigo-100 dark:shadow-none" : "bg-white dark:bg-slate-700 text-slate-300 dark:text-slate-600"
                      )}>
                        <Bell className={cn("w-5 h-5", newReminder && "animate-pulse")} />
                      </div>
                      <div>
                        <p className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-tight">Operational Alert</p>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium lowercase">
                          {new Date(newDueDate).getTime() < (now.getTime() - 60000) ? "Invalid: Time elapsed" : "Trigger alarm at execution time"}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNewReminder(!newReminder)}
                      className={cn(
                        "w-12 h-6 rounded-full transition-all relative",
                        newReminder ? "bg-indigo-600" : "bg-slate-200 dark:bg-slate-700"
                      )}
                    >
                      <motion.div
                        animate={{ x: newReminder ? 26 : 2 }}
                        className="absolute top-1 w-4 h-4 rounded-full bg-white dark:bg-slate-300 shadow-sm"
                      />
                    </button>
                  </div>
                </div>

                <div className="flex gap-3 pt-4">
                  <button
                    type="submit"
                    className="w-full py-5 bg-indigo-600 text-white font-black rounded-2xl hover:bg-indigo-700 shadow-2xl shadow-indigo-100 dark:shadow-none transition-all active:scale-[0.98] uppercase tracking-widest text-xs"
                  >
                    Deploy Objective
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
