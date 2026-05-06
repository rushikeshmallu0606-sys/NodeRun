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
  orderBy
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useFirebase, handleFirestoreError, OperationType } from './FirebaseProvider';
import { GroceryItem } from '../types';
import { moveToTrash } from '../services/trashService';
import { useRealTimeDate } from '../hooks/useRealTimeDate';
import { useTheme } from './ThemeProvider';
import { 
  Plus, 
  ShoppingBasket, 
  Trash2, 
  Check,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { writeBatch } from 'firebase/firestore';

export default function Groceries() {
  const { user } = useFirebase();
  const { theme } = useTheme();
  const { todayStr } = useRealTimeDate();
  const [items, setItems] = useState<GroceryItem[]>([]);
  const [newItem, setNewItem] = useState('');
  const [newQty, setNewQty] = useState('');

  // Auto-reset logic: If the day changed, we clear the list.
  // In a real app we'd store the last reset date in Firestore for the user,
  // but here we can check if there are items and trigger a clear if needed,
  // or simply provide a clear all button that the user requested.
  // The user says "delete the groceries list everyday after 12 am".
  // I will implement a "Last Reset Date" in local storage for now to trigger it once a day.
  useEffect(() => {
    if (!user || items.length === 0) return;

    const lastReset = localStorage.getItem(`grocery_reset_${user.uid}`);
    if (lastReset && lastReset !== todayStr) {
      handleClearAll();
      localStorage.setItem(`grocery_reset_${user.uid}`, todayStr);
    } else if (!lastReset) {
      localStorage.setItem(`grocery_reset_${user.uid}`, todayStr);
    }
  }, [user, todayStr, items.length]);

  const handleClearAll = async () => {
    if (items.length === 0) return;
    try {
      const batch = writeBatch(db);
      items.forEach((item) => {
        if (item.id) {
          batch.delete(doc(db, 'groceries', item.id));
        }
      });
      await batch.commit();
    } catch (error) {
       handleFirestoreError(error, OperationType.DELETE, 'groceries_batch');
    }
  };

  useEffect(() => {
    if (!user) return;

    const groceryQuery = query(
      collection(db, 'groceries'),
      where('userId', '==', user.uid),
      orderBy('bought', 'asc')
    );
    const unsubscribe = onSnapshot(
      groceryQuery, 
      (snapshot) => {
        setItems(snapshot.docs.map(d => ({ id: d.id, ...d.data() }) as GroceryItem));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'groceries')
    );

    return () => unsubscribe();
  }, [user]);

  const addGrocery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.trim() || !user) return;
    try {
      await addDoc(collection(db, 'groceries'), {
        name: newItem,
        quantity: newQty,
        bought: false,
        userId: user.uid
      });
      setNewItem('');
      setNewQty('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'groceries');
    }
  };

  const toggleBought = async (item: GroceryItem) => {
    if (!item.id) return;
    try {
      await updateDoc(doc(db, 'groceries', item.id), { bought: !item.bought });
    } catch (error) {
       handleFirestoreError(error, OperationType.UPDATE, `groceries/${item.id}`);
    }
  };

  const deleteItem = async (id: string) => {
    try {
      const itemToDelete = items.find(i => i.id === id);
      if (itemToDelete) {
        const { id, ...data } = itemToDelete;
        await moveToTrash('groceries', id!, data);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `groceries/${id}`);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8 pb-12 transition-colors duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight leading-tight">Provision Ledger</h1>
          <p className="text-slate-400 dark:text-slate-500 text-xs sm:text-sm font-medium italic">Tactical registry of essential necessities.</p>
        </div>
      </div>

      <div className="flex flex-col lg:grid lg:grid-cols-12 gap-6 sm:gap-10">
        <div className="lg:col-span-5 order-2 lg:order-1">
          <div className="bg-white dark:bg-slate-900 p-6 sm:p-10 rounded-[2rem] sm:rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm lg:sticky lg:top-24 hover:border-indigo-100 dark:hover:border-indigo-900 transition-all">
            <div className="mb-6 sm:mb-10">
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight">Add Item</h3>
              <p className="text-[9px] sm:text-[10px] font-black text-indigo-400 dark:text-indigo-500 uppercase tracking-widest mt-1">Direct Procurement</p>
            </div>
            <form onSubmit={addGrocery} className="space-y-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Article Designation</label>
                <input
                  required
                  type="text"
                  value={newItem}
                  onChange={(e) => setNewItem(e.target.value)}
                  placeholder="e.g. Organic Produce"
                  className="w-full px-6 py-4 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl font-bold text-slate-800 dark:text-slate-100 focus:ring-4 focus:ring-indigo-500/5 placeholder:text-slate-200 dark:placeholder:text-slate-700 transition-all"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Quantification</label>
                <input
                  type="text"
                  value={newQty}
                  onChange={(e) => setNewQty(e.target.value)}
                  placeholder="e.g. 5 Units"
                  className="w-full px-6 py-4 bg-slate-50 dark:bg-slate-800 border-none rounded-2xl font-bold text-slate-800 dark:text-slate-100 focus:ring-4 focus:ring-indigo-500/5 placeholder:text-slate-200 dark:placeholder:text-slate-700 transition-all"
                />
              </div>
              <button
                type="submit"
                className="w-full py-5 bg-indigo-600 text-white font-black rounded-2xl hover:bg-indigo-700 transition-all shadow-2xl shadow-indigo-100 dark:shadow-none active:scale-[0.98] uppercase tracking-widest text-xs"
              >
                Append to Registry
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-3 sm:space-y-4 order-1 lg:order-2">
          <AnimatePresence mode="popLayout">
            {items.length > 0 ? items.map((item) => (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className={cn(
                  "group flex items-center justify-between p-4 sm:p-6 bg-white dark:bg-slate-900 rounded-2xl sm:rounded-[1.5rem] border border-slate-100 dark:border-slate-800 shadow-sm transition-all",
                  item.bought 
                    ? "opacity-60 bg-slate-50 dark:bg-slate-800/50 border-transparent grayscale" 
                    : "hover:border-indigo-100 dark:hover:border-indigo-900 hover:shadow-md"
                )}
              >
                <div className="flex items-center gap-4 sm:gap-6">
                  <button
                    onClick={() => toggleBought(item)}
                    className={cn(
                      "w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl border flex items-center justify-center transition-all shadow-sm",
                      item.bought 
                        ? "bg-indigo-600 border-indigo-600 text-white" 
                        : "bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700 text-transparent hover:text-slate-300 dark:hover:text-slate-600"
                    )}
                  >
                    <Check className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>
                  <div className="overflow-hidden">
                    <p className={cn(
                      "text-base sm:text-lg font-extrabold text-slate-800 dark:text-slate-100 tracking-tight transition-all truncate max-w-[150px] sm:max-w-none", 
                      item.bought && "line-through text-slate-400 dark:text-slate-600"
                    )}>
                      {item.name}
                    </p>
                    <p className="text-[9px] sm:text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-1">
                      {item.quantity || "Provisioned Stock"}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => deleteItem(item.id!)}
                  className="p-2 sm:p-3 opacity-100 sm:opacity-0 group-hover:opacity-100 text-slate-300 dark:text-slate-700 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-lg sm:rounded-xl transition-all"
                >
                  <Trash2 className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              </motion.div>
            )) : (
               <div className="text-center py-20 sm:py-32 bg-white dark:bg-slate-900 rounded-[2rem] sm:rounded-[3rem] border border-dashed border-slate-200 dark:border-slate-800">
                 <div className="w-16 h-16 sm:w-20 sm:h-20 bg-slate-50 dark:bg-slate-800 rounded-2xl sm:rounded-3xl flex items-center justify-center mx-auto mb-4 sm:mb-6 rotate-6">
                    <ShoppingBasket className="w-8 h-8 sm:w-10 sm:h-10 text-slate-200 dark:text-slate-700" />
                 </div>
                 <p className="text-[9px] sm:text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Inventory Expired</p>
               </div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
