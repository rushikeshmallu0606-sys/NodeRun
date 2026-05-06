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
  orderBy,
  limit
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useFirebase, handleFirestoreError, OperationType } from './FirebaseProvider';
import { useTheme } from './ThemeProvider';
import { Transaction, TransactionType, Bill } from '../types';
import { moveToTrash } from '../services/trashService';
import { useRealTimeDate } from '../hooks/useRealTimeDate';
import { 
  Plus, 
  TrendingDown, 
  TrendingUp, 
  IndianRupee, 
  Calendar, 
  Tag, 
  Trash2,
  ArrowUpRight,
  ArrowDownRight,
  PieChart as PieChartIcon,
  Activity,
  Bell,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format, startOfMonth, endOfMonth, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { cn, formatCurrency } from '../lib/utils';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  Cell
} from 'recharts';

export default function Finances() {
  const { user } = useFirebase();
  const { theme } = useTheme();
  const { date: currentDay, todayStr } = useRealTimeDate();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);

  // Form state
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<TransactionType>('expense');
  const [category, setCategory] = useState('');
  const [date, setDate] = useState(todayStr);
  const [description, setDescription] = useState('');

  // Bill Form state
  const [billName, setBillName] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDate, setBillDate] = useState(todayStr);
  const [billReminder, setBillReminder] = useState(true);

  // Auto-sync date when day changes
  useEffect(() => {
    setDate(todayStr);
    setBillDate(todayStr);
  }, [todayStr]);

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'transactions'),
      where('userId', '==', user.uid),
      orderBy('date', 'desc')
    );

    const bq = query(
      collection(db, 'bills'),
      where('userId', '==', user.uid),
      orderBy('dueDate', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Transaction[];
      setTransactions(list);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'transactions');
    });

    const unsubBills = onSnapshot(bq, (snapshot) => {
      setBills(snapshot.docs.map(d => ({ id: d.id, ...d.data() }) as Bill));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'bills');
    });

    return () => {
      unsubscribe();
      unsubBills();
    };
  }, [user]);

  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !amount || !category) return;

    try {
      await addDoc(collection(db, 'transactions'), {
        amount: parseFloat(amount),
        type,
        category,
        date: new Date(date).toISOString(),
        description,
        userId: user.uid,
        createdAt: serverTimestamp()
      });
      setIsAddModalOpen(false);
      setAmount('');
      setCategory('');
      setDescription('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'transactions');
    }
  };

  const handleAddBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !billName || !billAmount) return;

    try {
      await addDoc(collection(db, 'bills'), {
        name: billName,
        amount: parseFloat(billAmount),
        dueDate: billDate,
        paid: false,
        reminder: billReminder,
        userId: user.uid
      });
      setIsBillModalOpen(false);
      setBillName('');
      setBillAmount('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'bills');
    }
  };

  const toggleBillPaid = async (bill: Bill) => {
    if (!bill.id) return;
    try {
      await updateDoc(doc(db, 'bills', bill.id), { paid: !bill.paid });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bills/${bill.id}`);
    }
  };

  const deleteBill = async (id: string) => {
    try {
      const billToDelete = bills.find(b => b.id === id);
      if (billToDelete) {
        const { id, ...data } = billToDelete;
        await moveToTrash('bills', id!, data);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `bills/${id}`);
    }
  };

  const deleteTransaction = async (id: string) => {
    try {
      const transactionToDelete = transactions.find(t => t.id === id);
      if (transactionToDelete) {
        const { id, ...data } = transactionToDelete;
        await moveToTrash('transactions', id!, data);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `transactions/${id}`);
    }
  };

  // Calculations
  const monthStart = startOfMonth(currentDay);
  const monthEnd = endOfMonth(currentDay);
  const dayStart = startOfDay(currentDay);
  const dayEnd = endOfDay(currentDay);

  const monthTransactions = transactions.filter(t => 
    isWithinInterval(new Date(t.date), { start: monthStart, end: monthEnd })
  );

  const todayTransactions = transactions.filter(t =>
    isWithinInterval(new Date(t.date), { start: dayStart, end: dayEnd })
  );

  const dailyBurn = todayTransactions
    .filter(t => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const totalIncome = monthTransactions
    .filter(t => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);

  const totalExpense = monthTransactions
    .filter(t => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const balance = totalIncome - totalExpense;

  // Chart data (Grouped by category)
  const categoryData = monthTransactions
    .filter(t => t.type === 'expense')
    .reduce((acc: any[], t) => {
      const existing = acc.find(item => item.name === t.category);
      if (existing) {
        existing.value += t.amount;
      } else {
        acc.push({ name: t.category, value: t.amount });
      }
      return acc;
    }, [])
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  return (
    <div className="space-y-6 sm:space-y-8 pb-12 transition-colors duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight leading-tight">Capital Matrix</h1>
          <p className="text-slate-400 dark:text-slate-500 text-xs sm:text-sm font-medium italic">Liquidity tracking and movement analysis.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <button
            onClick={() => setIsBillModalOpen(true)}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl sm:rounded-2xl transition-all hover:bg-rose-100 dark:hover:bg-rose-900/40 shadow-sm border border-rose-100 dark:border-rose-900/50"
          >
            <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="font-extrabold text-[10px] sm:text-sm uppercase tracking-widest">Bill</span>
          </button>
          <div className="hidden sm:flex items-center gap-2 bg-white dark:bg-slate-900 px-4 py-2 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm">
             <Activity className="w-3 h-3 text-indigo-500 animate-pulse" />
             <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">Daily Burn: {formatCurrency(dailyBurn)}</span>
          </div>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-indigo-600 text-white px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl sm:rounded-2xl transition-all hover:bg-indigo-700 shadow-xl shadow-indigo-100 dark:shadow-none"
          >
            <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="font-extrabold text-[10px] sm:text-sm uppercase tracking-widest">Entry</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-6 sm:gap-8">
        <div className="col-span-full space-y-6">
           <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight">Active Obligations</h3>
                <p className="text-[9px] sm:text-[10px] font-black text-rose-400 dark:text-rose-500 uppercase tracking-widest mt-1">Monthly Bill Tracker</p>
              </div>
           </div>
           
           <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
             <AnimatePresence mode="popLayout">
               {bills.filter(b => isWithinInterval(new Date(b.dueDate), { start: monthStart, end: monthEnd })).map((bill) => (
                 <motion.div
                   key={bill.id}
                   layout
                   initial={{ opacity: 0, scale: 0.95 }}
                   animate={{ opacity: 1, scale: 1 }}
                   exit={{ opacity: 0, scale: 0.95 }}
                   className={cn(
                     "p-5 sm:p-6 rounded-[1.5rem] sm:rounded-[2rem] border transition-all relative overflow-hidden group shadow-sm",
                     bill.paid 
                        ? "bg-slate-50/50 dark:bg-slate-800/20 border-slate-100 dark:border-slate-800 grayscale-[0.5]" 
                        : "bg-white dark:bg-slate-900 border-rose-100 dark:border-rose-900/50 hover:shadow-lg hover:shadow-rose-100/20 dark:hover:shadow-none"
                   )}
                 >
                    <div className="flex items-center justify-between mb-3 sm:mb-4">
                       <div className={cn(
                         "p-2 sm:p-3 rounded-lg sm:rounded-xl",
                         bill.paid ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-500" : "bg-rose-50 dark:bg-rose-900/30 text-rose-500"
                       )}>
                         {bill.paid ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
                       </div>
                       <div className="flex items-center gap-1 opacity-100 transition-opacity">
                          <button onClick={() => toggleBillPaid(bill)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 dark:text-slate-600 hover:text-indigo-600 dark:hover:text-indigo-400 transition-all">
                             <CheckCircle2 className="w-4 h-4" />
                          </button>
                          <button onClick={() => deleteBill(bill.id!)} className="p-2 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-lg text-slate-300 dark:text-slate-700 hover:text-rose-500 dark:hover:text-rose-400 transition-all" aria-label="Delete bill">
                             <Trash2 className="w-4 h-4" />
                          </button>
                       </div>
                    </div>
                    <p className="text-base sm:text-lg font-black text-slate-800 dark:text-slate-100 truncate">{bill.name}</p>
                    <p className="text-sm font-black text-slate-400 dark:text-slate-500 mt-0.5">{formatCurrency(bill.amount)}</p>
                    
                    <div className="mt-5 sm:mt-6 flex items-center justify-between">
                       <div className="flex flex-col">
                          <span className="text-[8px] sm:text-[9px] font-black uppercase tracking-widest text-slate-300 dark:text-slate-700">Terms due</span>
                          <span className="text-[9px] sm:text-[10px] font-black text-slate-500 dark:text-slate-400">{format(new Date(bill.dueDate), 'MMM d, yyyy')}</span>
                       </div>
                       {bill.reminder && (
                         <div className="w-7 h-7 sm:w-8 sm:h-8 bg-indigo-50 dark:bg-indigo-900/30 rounded-lg flex items-center justify-center text-indigo-400 dark:text-indigo-500">
                           <Bell className="w-3.5 h-3.5 sm:w-4 h-4" />
                         </div>
                       )}
                    </div>
                 </motion.div>
               ))}
               {bills.length === 0 && (
                 <div className="col-span-full py-8 sm:py-12 bg-slate-50/30 dark:bg-slate-900/30 rounded-[2rem] sm:rounded-[3rem] border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center italic text-slate-300 dark:text-slate-700 gap-2">
                    <CheckCircle2 className="w-8 h-8 opacity-20" />
                    <p className="text-[9px] font-black uppercase tracking-widest">No active obligations</p>
                 </div>
               )}
             </AnimatePresence>
           </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="p-6 sm:p-8 bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm relative overflow-hidden group hover:border-emerald-100 dark:hover:border-emerald-900 transition-all">
          <div className="flex items-center justify-between mb-4 sm:mb-8 relative z-10">
            <div className="w-10 h-10 sm:w-12 sm:h-12 bg-emerald-50 dark:bg-emerald-900/30 rounded-xl sm:rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-100/50 dark:shadow-none">
              <TrendingUp className="text-emerald-500 dark:text-emerald-400 w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 px-2 sm:px-3 py-1 rounded-full">Inflow</span>
          </div>
          <p className="text-[9px] sm:text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest relative z-10">Monthly Income</p>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight mt-1 relative z-10">{formatCurrency(totalIncome)}</h3>
          <ArrowUpRight className="absolute -right-6 -bottom-6 w-24 h-24 sm:w-32 sm:h-32 text-slate-50 dark:text-slate-800 opacity-40 group-hover:text-emerald-50 dark:group-hover:text-emerald-900/20 transition-all pointer-events-none" />
        </div>

        <div className="p-6 sm:p-8 bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm relative overflow-hidden group hover:border-rose-100 dark:hover:border-rose-900 transition-all">
          <div className="flex items-center justify-between mb-4 sm:mb-8 relative z-10">
            <div className="w-10 h-10 sm:w-12 sm:h-12 bg-rose-50 dark:bg-rose-900/30 rounded-xl sm:rounded-2xl flex items-center justify-center shadow-lg shadow-rose-100/50 dark:shadow-none">
              <TrendingDown className="text-rose-500 dark:text-rose-400 w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-widest text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/30 px-2 sm:px-3 py-1 rounded-full">Outflow</span>
          </div>
          <p className="text-[9px] sm:text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest relative z-10">Monthly Expense</p>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight mt-1 relative z-10">{formatCurrency(totalExpense)}</h3>
          <ArrowDownRight className="absolute -right-6 -bottom-6 w-24 h-24 sm:w-32 sm:h-32 text-slate-50 dark:text-slate-800 opacity-40 group-hover:text-rose-50 dark:group-hover:text-rose-900/20 transition-all pointer-events-none" />
        </div>

        <div className={cn(
          "col-span-full sm:col-span-2 lg:col-span-1 p-6 sm:p-8 rounded-2xl sm:rounded-3xl border shadow-xl relative overflow-hidden group transition-all",
          balance >= 0 
            ? "bg-indigo-600 text-white border-indigo-700 shadow-indigo-100 dark:shadow-none" 
            : "bg-white dark:bg-slate-900 border-rose-100 dark:border-slate-800"
        )}>
          <div className="flex items-center justify-between mb-4 sm:mb-8 relative z-10">
            <div className={cn(
              "w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl flex items-center justify-center shadow-lg",
              balance >= 0 ? "bg-white/20 shadow-black/10" : "bg-rose-50 dark:bg-rose-900/30 shadow-rose-100/50 dark:shadow-none"
            )}>
              <IndianRupee className={cn("w-5 h-5 sm:w-6 sm:h-6", balance >= 0 ? "text-white" : "text-rose-500 dark:text-rose-400")} />
            </div>
            <span className={cn(
              "text-[9px] sm:text-[10px] font-black uppercase tracking-widest px-2 sm:px-3 py-1 rounded-full",
              balance >= 0 ? "bg-white/20 text-white" : "bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400"
            )}>Net Position</span>
          </div>
          <p className={cn("text-[9px] sm:text-[10px] font-black uppercase tracking-widest relative z-10", balance >= 0 ? "text-indigo-100" : "text-slate-400 dark:text-slate-500")}>Available Capital</p>
          <h3 className={cn("text-2xl sm:text-3xl font-extrabold tracking-tight mt-1 relative z-10", balance >= 0 ? "text-white" : "text-slate-800 dark:text-slate-100")}>{formatCurrency(balance)}</h3>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-6">
        {/* Spending Chart */}
        <div className="col-span-full lg:col-span-12 xl:col-span-7 p-8 bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden relative">
          <div className="flex items-center justify-between mb-10">
            <div>
              <h3 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight">Resource Allocation</h3>
              <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-1">Spending Categorization</p>
            </div>
            <div className="w-10 h-10 bg-slate-50 dark:bg-slate-800 rounded-xl flex items-center justify-center text-slate-300 dark:text-slate-600">
              <PieChartIcon className="w-5 h-5" />
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={theme === 'dark' ? '#1e293b' : '#f1f5f9'} />
                <XAxis type="number" hide />
                <YAxis 
                  dataKey="name" 
                  type="category" 
                  axisLine={false} 
                  tickLine={false} 
                  fontSize={10} 
                  fontWeight={800}
                  textAnchor="end"
                  width={90}
                  tick={{ fill: theme === 'dark' ? '#475569' : '#94a3b8' }}
                />
                <Tooltip 
                  cursor={{ fill: 'transparent' }}
                  contentStyle={{ 
                    borderRadius: '20px', 
                    border: 'none', 
                    boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)', 
                    padding: '16px',
                    backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
                    color: theme === 'dark' ? '#f8fafc' : '#1e293b'
                  }}
                />
                <Bar dataKey="value" radius={[0, 8, 8, 0]} barSize={24}>
                  {categoryData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={theme === 'dark' ? ['#4f46e5', '#4338ca', '#3730a3', '#312e81', '#1e1b4b'][index % 5] : ['#4f46e5', '#6366f1', '#818cf8', '#a5b4fc', '#c7d2fe'][index % 5]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="col-span-full lg:col-span-12 xl:col-span-5 p-6 sm:p-8 bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col min-h-[360px] sm:min-h-[400px]">
          <div className="flex items-center justify-between mb-6 sm:mb-8">
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight">Ledger Feed</h3>
            <div className="px-2 sm:px-3 py-1 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-full text-[8px] sm:text-[10px] font-black uppercase tracking-widest leading-none">Real-time</div>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto pr-1 sm:pr-2 custom-scrollbar">
            {transactions.length > 0 ? (
              transactions.map((t) => (
                <div key={t.id} className="flex items-center justify-between p-3 sm:p-4 bg-slate-50/50 dark:bg-slate-800/20 hover:bg-slate-50 dark:hover:bg-slate-800 border border-transparent hover:border-slate-100 dark:hover:border-slate-700 rounded-xl sm:rounded-2xl transition-all group">
                  <div className="flex items-center gap-3 sm:gap-4">
                    <div className={cn(
                      "w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center transition-all",
                      t.type === 'income' ? "bg-white dark:bg-slate-700 text-emerald-500 shadow-sm" : "bg-white dark:bg-slate-700 text-rose-500 shadow-sm"
                    )}>
                      {t.type === 'income' ? <ArrowUpRight className="w-4 h-4 sm:w-5 sm:h-5" /> : <ArrowDownRight className="w-4 h-4 sm:w-5 sm:h-5" />}
                    </div>
                    <div className="overflow-hidden">
                      <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 tracking-tight leading-tight truncate max-w-[100px] sm:max-w-none">{t.category}</p>
                      <p className="text-[8px] sm:text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-1">{format(new Date(t.date), 'MMM d, yyyy')}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 sm:gap-4">
                    <span className={cn(
                      "text-xs sm:text-sm font-black tracking-tighter",
                      t.type === 'income' ? "text-emerald-600 dark:text-emerald-400" : "text-slate-800 dark:text-slate-200"
                    )}>
                      {t.type === 'income' ? '+' : '-'}{formatCurrency(t.amount)}
                    </span>
                    <button 
                      onClick={() => deleteTransaction(t.id!)}
                      className="p-1 sm:p-2 opacity-100 transition-all hover:bg-rose-50 dark:hover:bg-rose-900/30 text-slate-300 dark:text-slate-700 hover:text-rose-500 dark:hover:text-rose-400 rounded-lg sm:rounded-xl"
                      aria-label="Delete transaction"
                    >
                      <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-slate-200 dark:text-slate-800 py-10 opacity-50">
                <IndianRupee className="w-10 h-10 sm:w-12 sm:h-12 mb-4 opacity-20" />
                <p className="text-[9px] sm:text-[10px] uppercase font-black tracking-widest">Static Feed</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add Transaction Modal */}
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
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl z-[101] overflow-hidden border border-transparent dark:border-slate-800"
            >
              <form onSubmit={handleAddTransaction} className="p-8 space-y-8">
                <div className="flex items-center justify-between">
                   <div>
                    <h2 className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight">Financial Record</h2>
                    <p className="text-[10px] font-black text-indigo-400 dark:text-indigo-500 uppercase tracking-widest mt-1">Transaction Entry</p>
                   </div>
                  <button type="button" onClick={() => setIsAddModalOpen(false)} className="p-3 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-2xl transition-all text-slate-400 dark:text-slate-500">
                    <Plus className="w-5 h-5 rotate-45" />
                  </button>
                </div>

                <div className="space-y-6">
                  <div className="flex p-1 bg-slate-50 dark:bg-slate-800 rounded-2xl gap-1">
                    {(['expense', 'income'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setType(t)}
                        className={cn(
                          "flex-1 py-3 text-[10px] font-black rounded-xl uppercase tracking-widest transition-all",
                          type === t 
                            ? (t === 'expense' ? "bg-rose-600 text-white shadow-lg shadow-rose-100 dark:shadow-none" : "bg-emerald-600 text-white shadow-lg shadow-emerald-100 dark:shadow-none") 
                            : "text-slate-400 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-400"
                        )}
                      >
                        {t}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Amount (INR)</label>
                    <div className="relative">
                      <IndianRupee className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-300 dark:text-slate-700" />
                      <input
                        required
                        type="number"
                        step="0.01"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="0.00"
                        className="w-full pl-14 pr-6 py-5 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl text-3xl font-black text-slate-800 dark:text-slate-100 focus:ring-4 focus:ring-indigo-500/5 placeholder:text-slate-200 dark:placeholder:text-slate-700 transition-all font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Category</label>
                      <input
                        required
                        type="text"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        placeholder="e.g. Subsistence"
                        className="w-full px-5 py-4 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl text-sm font-bold text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500/10 placeholder:text-slate-300 dark:placeholder:text-slate-700 transition-all"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Effective Date</label>
                      <input
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full px-5 py-4 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl text-[11px] font-black uppercase text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500/10 transition-all"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Description</label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Context of transaction..."
                      className="w-full px-5 py-4 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl text-sm font-medium text-slate-600 dark:text-slate-400 focus:ring-2 focus:ring-indigo-500/10 placeholder:text-slate-300 dark:placeholder:text-slate-700 transition-all"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-5 bg-indigo-600 text-white font-black rounded-2xl hover:bg-indigo-700 transition-all shadow-2xl shadow-indigo-100 dark:shadow-none active:scale-[0.98] uppercase tracking-widest text-xs"
                >
                  Commit Transaction
                </button>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Add Bill Modal */}
      <AnimatePresence>
        {isBillModalOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsBillModalOpen(false)}
              className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[100]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl z-[101] overflow-hidden border border-transparent dark:border-slate-800"
            >
              <form onSubmit={handleAddBill} className="p-8 space-y-8">
                <div className="flex items-center justify-between">
                   <div>
                    <h2 className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight">Register Obligation</h2>
                    <p className="text-[10px] font-black text-rose-400 dark:text-rose-500 uppercase tracking-widest mt-1">Bill Entry System</p>
                   </div>
                  <button type="button" onClick={() => setIsBillModalOpen(false)} className="p-3 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-2xl transition-all text-slate-400 dark:text-slate-500">
                    <Plus className="w-5 h-5 rotate-45" />
                  </button>
                </div>

                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Bill Designation</label>
                    <input
                      required
                      type="text"
                      value={billName}
                      onChange={(e) => setBillName(e.target.value)}
                      placeholder="e.g. Electric Utility"
                      className="w-full px-6 py-4 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl font-bold text-slate-800 dark:text-slate-100 focus:ring-4 focus:ring-rose-500/5 placeholder:text-slate-200 dark:placeholder:text-slate-700 transition-all"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Total Due (INR)</label>
                    <div className="relative">
                      <IndianRupee className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-300 dark:text-slate-700" />
                      <input
                        required
                        type="number"
                        step="0.01"
                        value={billAmount}
                        onChange={(e) => setBillAmount(e.target.value)}
                        placeholder="0.00"
                        className="w-full pl-14 pr-6 py-5 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl text-2xl font-black text-slate-800 dark:text-slate-100 focus:ring-4 focus:ring-rose-500/5 placeholder:text-slate-200 dark:placeholder:text-slate-700 transition-all font-mono"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Due Date</label>
                    <input
                      required
                      type="date"
                      value={billDate}
                      onChange={(e) => setBillDate(e.target.value)}
                      className="w-full px-6 py-4 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl font-bold text-slate-800 dark:text-slate-100 focus:ring-4 focus:ring-rose-500/5"
                    />
                  </div>

                  <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl transition-all">
                    <div className="flex items-center gap-3">
                       <Bell className={cn("w-5 h-5 transition-colors", billReminder ? "text-indigo-600 dark:text-indigo-400" : "text-slate-300 dark:text-slate-700")} />
                       <div>
                          <p className="text-[11px] font-black text-slate-700 dark:text-slate-200">Notification Protocol</p>
                          <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500">Trigger alert on proximity</p>
                       </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBillReminder(!billReminder)}
                      className={cn(
                        "w-12 h-6 rounded-full transition-all relative",
                        billReminder ? "bg-indigo-600" : "bg-slate-200 dark:bg-slate-700"
                      )}
                    >
                      <motion.div
                        animate={{ x: billReminder ? 26 : 2 }}
                        className="absolute top-1 w-4 h-4 rounded-full bg-white dark:bg-slate-300 shadow-sm"
                      />
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-5 bg-rose-600 text-white font-black rounded-2xl hover:bg-rose-700 transition-all shadow-2xl shadow-rose-100 dark:shadow-none active:scale-[0.98] uppercase tracking-widest text-xs"
                >
                  Confirm Obligation
                </button>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
