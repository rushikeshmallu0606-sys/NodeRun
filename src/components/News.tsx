import React, { useState, useEffect } from 'react';
import { fetchNews, isCached } from '../services/newsService';
import { NewsArticle } from '../types';
import { 
  Trophy, 
  Globe, 
  Zap, 
  LineChart, 
  ExternalLink, 
  Clock, 
  RefreshCw,
  Newspaper
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { formatDistanceToNow } from 'date-fns';

type Category = NewsArticle['category'];

const CATEGORIES: { id: Category, label: string, icon: any, color: string }[] = [
  { id: 'cricket', label: 'Cricket', icon: Trophy, color: 'text-orange-500 bg-orange-50' },
  { id: 'current-affairs', label: 'Current Affairs', icon: Zap, color: 'text-yellow-500 bg-yellow-50' },
  { id: 'geopolitics', label: 'Geopolitics', icon: Globe, color: 'text-blue-500 bg-blue-50' },
  { id: 'nse', label: 'NSE India', icon: LineChart, color: 'text-emerald-500 bg-emerald-50' },
  { id: 'indian-stock-market', label: 'Stock Market', icon: LineChart, color: 'text-indigo-500 bg-indigo-50' },
  { id: 'upsc', label: 'UPSC Archive', icon: Newspaper, color: 'text-rose-500 bg-rose-50' },
];

export default function News() {
  const [activeCategory, setActiveCategory] = useState<Category>('cricket');
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNews = async (category: Category, forceRefresh = false) => {
    const alreadyCached = isCached(category);
    if (!alreadyCached || forceRefresh) {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await fetchNews(category);
      setArticles(data);
    } catch (err) {
      setError('Failed to fetch intelligence report.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNews(activeCategory);
  }, [activeCategory]);

  useEffect(() => {
    // Initial pre-load of all categories in background
    CATEGORIES.forEach(cat => {
      if (cat.id !== activeCategory) {
        fetchNews(cat.id);
      }
    });
  }, []);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight leading-tight">Intelligence Matrix</h1>
          <p className="text-slate-400 dark:text-slate-500 text-sm font-medium italic">Global news grounding and real-time analysis.</p>
        </div>
        <button
          onClick={() => loadNews(activeCategory, true)}
          className="flex items-center justify-center gap-2 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-400 px-6 py-3 rounded-2xl transition-all hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm active:scale-[0.98]"
        >
          <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
          <span className="font-extrabold text-[10px] uppercase tracking-widest">Resync Feed</span>
        </button>
      </div>

      <div className="flex flex-nowrap lg:flex-wrap gap-3 p-1.5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl lg:rounded-[1.5rem] w-full lg:w-fit shadow-xl shadow-slate-200/50 dark:shadow-none transition-colors overflow-x-auto scrollbar-hide">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setActiveCategory(cat.id)}
            className={cn(
              "flex items-center gap-2 lg:gap-3 px-4 lg:px-6 py-2 lg:py-3 rounded-xl lg:rounded-[1.25rem] text-[9px] lg:text-[10px] font-black uppercase tracking-widest transition-all shrink-0",
              activeCategory === cat.id 
                ? "bg-indigo-600 text-white shadow-lg shadow-indigo-100 dark:shadow-none" 
                : "text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            )}
          >
            <cat.icon className={cn("w-3 h-3 lg:w-4 lg:h-4", activeCategory === cat.id ? "text-white" : "text-slate-300 dark:text-slate-700")} />
            {cat.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6">
        <AnimatePresence mode="wait">
          {loading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="py-32 flex flex-col items-center justify-center text-center space-y-4"
            >
              <div className="relative">
                <div className="w-16 h-16 border-4 border-indigo-100 dark:border-indigo-900/30 border-t-indigo-600 rounded-full animate-spin" />
                <Newspaper className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 text-indigo-600 dark:text-indigo-400" />
              </div>
              <p className="text-[10px] font-black text-slate-400 dark:text-slate-600 uppercase tracking-[0.2em] animate-pulse">Scanning global networks...</p>
            </motion.div>
          ) : error ? (
            <motion.div
              key="error"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="py-24 text-center bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-rose-200 dark:border-rose-900/50"
            >
              <div className="w-16 h-16 bg-rose-50 dark:bg-rose-900/20 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Zap className="w-8 h-8 text-rose-300 dark:text-rose-700" />
              </div>
              <p className="text-rose-400 dark:text-rose-500 text-[10px] font-black uppercase tracking-widest">{error}</p>
            </motion.div>
          ) : articles.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-12">
              {articles.map((article, idx) => (
                <motion.a
                  key={idx}
                  href={article.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.1 }}
                  className="group bg-white dark:bg-slate-900 p-8 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm hover:shadow-xl hover:border-indigo-100 dark:hover:border-indigo-900 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start mb-6">
                      <div className={cn(
                        "px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest",
                        CATEGORIES.find(c => c.id === article.category)?.color
                          .replace('bg-', 'dark:bg-Opacity-20 bg-') // Simplified dark color logic for categories
                      )}>
                        {article.source}
                      </div>
                      <ExternalLink className="w-4 h-4 text-slate-200 dark:text-slate-700 group-hover:text-indigo-400 transition-colors" />
                    </div>
                    <h3 className="text-lg font-extrabold text-slate-800 dark:text-slate-100 tracking-tight leading-tight group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      {article.title}
                    </h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-4 font-medium leading-relaxed">
                      {article.summary}
                    </p>
                  </div>
                  <div className="mt-8 pt-6 border-t border-slate-50 dark:border-slate-800 flex items-center gap-4 text-[10px] font-black text-slate-400 dark:text-slate-600 uppercase tracking-widest">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{article.publishedAt}</span>
                    </div>
                  </div>
                </motion.a>
              ))}
            </div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="py-24 text-center bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800"
            >
              <div className="w-16 h-16 bg-slate-50 dark:bg-slate-800 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Newspaper className="w-8 h-8 text-slate-200 dark:text-slate-700" />
              </div>
              <p className="text-slate-400 dark:text-slate-500 text-[10px] font-black uppercase tracking-widest">No intelligence gathered</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
