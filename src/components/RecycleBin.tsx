import React, { useState, useEffect } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  orderBy
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useFirebase, handleFirestoreError, OperationType } from './FirebaseProvider';
import { restoreFromTrash, permanentDelete, emptyTrash } from '../services/trashService';
import { useTheme } from './ThemeProvider';
import { 
  Trash2, 
  RefreshCw, 
  History, 
  Search,
  AlertCircle,
  FileText,
  IndianRupee,
  Briefcase,
  CheckSquare,
  Lightbulb,
  Droplets,
  Utensils,
  ShoppingBasket,
  XCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format, subDays, isBefore } from 'date-fns';
import { cn, formatCurrency } from '../lib/utils';

interface TrashItem {
  id: string;
  originalCollection: string;
  originalId: string;
  data: any;
  deletedAt: string;
  userId: string;
}

export default function RecycleBin() {
  const { user } = useFirebase();
  const { theme } = useTheme();
  const [items, setItems] = useState<TrashItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'trash'),
      where('userId', '==', user.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          ...data,
          id: doc.id
        };
      }) as TrashItem[];
      
      const sortedList = list.sort((a, b) => {
        const dateA = a.deletedAt ? new Date(a.deletedAt).getTime() : 0;
        const dateB = b.deletedAt ? new Date(b.deletedAt).getTime() : 0;
        return dateB - dateA;
      });
      setItems(sortedList);

      const thirtyDaysAgo = subDays(new Date(), 30);
      sortedList.forEach(item => {
        if (isBefore(new Date(item.deletedAt), thirtyDaysAgo)) {
          permanentDelete(item.id).catch(err => console.error(`Auto-cleanup failed for ${item.id}:`, err));
        }
      });
    }, (error) => {
      const info = error instanceof Error ? error.message : String(error);
      console.error('Trash Snapshot Error:', info);
    });

    return () => unsubscribe();
  }, [user]);

  const [isProcessing, setIsProcessing] = useState<string | null>(null);
  const [isEmptying, setIsEmptying] = useState(false);

  const handleRestore = async (item: TrashItem) => {
    setIsProcessing(item.id);
    try {
      await restoreFromTrash(item.id, item.originalCollection, item.originalId, item.data);
    } catch (error) {
      console.error('Restore failed:', error);
      alert('Failed to restore item.');
    } finally {
      setIsProcessing(null);
    }
  };

  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const handlePermanentDelete = async (id: string) => {
    if (confirmDelete !== id) {
      setConfirmDelete(id);
      setTimeout(() => setConfirmDelete(null), 3000);
      return;
    }

    setIsProcessing(id);
    try {
      await permanentDelete(id);
      setConfirmDelete(null);
    } catch (error) {
      console.error('Permanent delete failed:', error);
      let message = 'Failed to delete item.';
      try {
        if (error instanceof Error) {
          const parsed = JSON.parse(error.message);
          if (parsed.error && typeof parsed.error === 'string' && parsed.error.includes('permissions')) {
            message = 'Security Protocol Violation: You do not have permission to delete this record.';
          } else {
            message = `System Error: ${parsed.error || error.message}`;
          }
        }
      } catch {
        message = error instanceof Error ? error.message : 'Unknown error';
      }
      alert(message);
    } finally {
      setIsProcessing(null);
    }
  };

  const [confirmEmpty, setConfirmEmpty] = useState(false);

  const handleEmptyTrash = async () => {
    if (items.length === 0) return;
    if (!confirmEmpty) {
      setConfirmEmpty(true);
      setTimeout(() => setConfirmEmpty(false), 3000);
      return;
    }
    
    setIsEmptying(true);
    try {
      await emptyTrash(user!.uid, items);
      setConfirmEmpty(false);
    } catch (error) {
      console.error('Empty trash failed:', error);
      let message = 'Failed to empty trash.';
      try {
        if (error instanceof Error) {
          const parsed = JSON.parse(error.message);
          message = `Registry Purge Error: ${parsed.error || error.message}`;
        }
      } catch {
        message = error instanceof Error ? error.message : 'Unknown error';
      }
      alert(message);
    } finally {
      setIsEmptying(false);
    }
  };

  const getIcon = (collection: string) => {
    switch (collection) {
      case 'tasks': return <CheckSquare className="w-4 h-4" />;
      case 'bills': return <AlertCircle className="w-4 h-4" />;
      case 'transactions': return <IndianRupee className="w-4 h-4" />;
      case 'investments': return <Briefcase className="w-4 h-4" />;
      case 'notes': return <Lightbulb className="w-4 h-4" />;
      case 'waterLogs': return <Droplets className="w-4 h-4" />;
      case 'foodLogs': return <Utensils className="w-4 h-4" />;
      case 'groceries': return <ShoppingBasket className="w-4 h-4" />;
      default: return <FileText className="w-4 h-4" />;
    }
  };

  const getLabel = (item: TrashItem) => {
    const data = item.data;
    if (!data) return 'Corrupted Registry Entry';
    switch (item.originalCollection) {
      case 'tasks': return data.title || 'Untitled Task';
      case 'bills': return `${data.name || 'Unnamed Bill'} (${formatCurrency(data.amount || 0)})`;
      case 'transactions': return `${data.category || 'Transaction'} (${formatCurrency(data.amount || 0)})`;
      case 'investments': return `${data.name || 'Asset'} (${data.symbol || 'N/A'})`;
      case 'notes': return (data.content || '').substring(0, 30) + (data.content?.length > 30 ? '...' : '');
      case 'waterLogs': return `Water Entry (${data.amount || 0}ml)`;
      case 'foodLogs': return `Food Entry (${data.name || 'Calories'})`;
      case 'groceries': return data.name || 'Grocery Item';
      default: return 'Deleted Item';
    }
  };

  const filteredItems = items.filter(item => 
    getLabel(item).toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.originalCollection.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-8 pb-12 transition-colors duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight leading-tight">Secure Disposal</h1>
          <p className="text-slate-400 dark:text-slate-500 text-sm font-medium italic">Items here can be recovered or permanently redacted.</p>
        </div>
        
        {items.length > 0 && (
          <button
            onClick={handleEmptyTrash}
            disabled={isEmptying}
            className={cn(
              "flex items-center gap-2 px-6 py-3 rounded-2xl transition-all font-bold text-xs uppercase tracking-widest active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed shadow-sm",
              confirmEmpty 
                ? "bg-rose-600 text-white hover:bg-rose-700 shadow-rose-200 dark:shadow-none" 
                : "bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/30"
            )}
          >
            <XCircle className={cn("w-4 h-4", isEmptying && "animate-spin")} />
            {isEmptying ? 'Sanitizing...' : confirmEmpty ? 'Purge All Items?' : 'Empty Trash'}
          </button>
        )}
      </div>

      <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-900/30 rounded-2xl p-4 flex items-start gap-4">
        <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
        <p className="text-xs font-medium text-amber-700 dark:text-amber-400/90 leading-relaxed">
          Recycle Bin Protocol: Trashed items are stored here for 30 days. You can restore them to their original location at any time or manually purge them for permanent deletion. Items older than 30 days are automatically sanitized.
        </p>
      </div>

      <div className="space-y-6">
        <div className="relative group">
          <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-300 dark:text-slate-700 group-focus-within:text-indigo-400 transition-colors" />
          <input
            type="text"
            placeholder="Search trash registry..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-14 pr-6 py-5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl focus:outline-none focus:ring-4 focus:ring-indigo-500/5 transition-all text-sm font-bold shadow-sm placeholder:text-slate-200 dark:placeholder:text-slate-800 text-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-1 gap-3">
          <AnimatePresence mode="popLayout">
            {filteredItems.length > 0 ? (
              filteredItems.map((item) => (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="p-4 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-sm flex items-center justify-between group hover:border-indigo-100 dark:hover:border-indigo-900 transition-all"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-slate-50 dark:bg-slate-800 rounded-xl flex items-center justify-center text-slate-400 dark:text-slate-600">
                      {getIcon(item.originalCollection)}
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">{getLabel(item)}</h4>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[9px] font-black uppercase tracking-widest text-indigo-400 dark:text-indigo-500 bg-indigo-50 dark:bg-indigo-900/30 px-2 py-0.5 rounded">
                          {item.originalCollection}
                        </span>
                        <span className="text-[9px] font-bold text-slate-400 dark:text-slate-600 uppercase tracking-tighter">
                          Deleted {format(new Date(item.deletedAt), 'MMM d, h:mm a')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleRestore(item)}
                      disabled={isProcessing === item.id}
                      className="flex items-center gap-2 px-4 py-2 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 rounded-xl hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Restore item"
                    >
                      <RefreshCw className={cn("w-4 h-4", isProcessing === item.id && "animate-spin")} />
                      <span className="text-[10px] font-black uppercase tracking-widest hidden sm:inline">
                        {isProcessing === item.id ? 'Restoring...' : 'Restore'}
                      </span>
                    </button>
                    <button
                      onClick={() => handlePermanentDelete(item.id)}
                      disabled={isProcessing === item.id}
                      className={cn(
                        "flex items-center gap-2 px-4 py-2 rounded-xl transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed font-bold text-[10px] uppercase tracking-widest",
                        confirmDelete === item.id 
                          ? "bg-rose-600 text-white hover:bg-rose-700" 
                          : "bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/30"
                      )}
                      title="Delete permanently"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span className="hidden sm:inline">
                        {isProcessing === item.id 
                          ? 'Deleting...' 
                          : confirmDelete === item.id 
                            ? 'Really Delete?' 
                            : 'Permanently Delete'}
                      </span>
                    </button>
                  </div>
                </motion.div>
              ))
            ) : (
              <div className="py-24 text-center bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800">
                <History className="w-12 h-12 text-slate-200 dark:text-slate-800 mx-auto mb-4 opacity-20" />
                <p className="text-slate-400 dark:text-slate-600 text-[10px] font-black uppercase tracking-widest">Trash Registry is Empty</p>
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
