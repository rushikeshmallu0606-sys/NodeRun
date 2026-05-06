import React, { useState, useEffect } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  deleteDoc, 
  doc, 
  serverTimestamp,
  orderBy
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useFirebase, handleFirestoreError, OperationType } from './FirebaseProvider';
import { Note } from '../types';
import { moveToTrash } from '../services/trashService';
import { 
  Lightbulb, 
  Trash2,
  Plus,
  Sparkles,
  Loader2,
  Zap,
  Check
} from 'lucide-react';
import { enrichIdea } from '../services/aiService';
import { updateDoc } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import { parseFirestoreDate } from '../lib/utils';

export default function Ideas() {
  const { user } = useFirebase();
  const [notes, setNotes] = useState<Note[]>([]);
  const [newNote, setNewNote] = useState('');
  const [isEnriching, setIsEnriching] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;

    const notesQuery = query(
      collection(db, 'notes'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );
    const unsubscribe = onSnapshot(
      notesQuery, 
      (snapshot) => {
        setNotes(snapshot.docs.map(d => ({ id: d.id, ...d.data() }) as Note));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'notes')
    );

    return () => unsubscribe();
  }, [user]);

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote.trim() || !user) return;
    try {
      await addDoc(collection(db, 'notes'), {
        content: newNote,
        userId: user.uid,
        createdAt: serverTimestamp(),
        tags: []
      });
      setNewNote('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'notes');
    }
  };

  const deleteNote = async (id: string) => {
    try {
      const noteToDelete = notes.find(n => n.id === id);
      if (noteToDelete) {
        const { id: _, ...data } = noteToDelete;
        await moveToTrash('notes', id, data);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `notes/${id}`);
    }
  };

  const handleEnrich = async (note: Note) => {
    if (!note.id || isEnriching) return;
    setIsEnriching(note.id);
    try {
      const enrichment = await enrichIdea(note.content);
      await updateDoc(doc(db, 'notes', note.id), {
        aiSummary: enrichment.summary,
        insights: enrichment.insights,
        tags: enrichment.tags,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `notes/${note.id}`);
    } finally {
      setIsEnriching(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight leading-tight">Intellectual Archive</h1>
          <p className="text-slate-400 dark:text-slate-500 text-sm font-medium italic">Conceptual preservation and paradigm shifts.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-4">
          <div className="bg-white dark:bg-slate-900 p-10 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm sticky top-24 transition-colors">
            <div className="mb-10">
              <h3 className="text-2xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight">Archive Entry</h3>
              <p className="text-[10px] font-black text-indigo-400 dark:text-indigo-500 uppercase tracking-widest mt-1">Direct Transcription</p>
            </div>
            <form onSubmit={addNote} className="space-y-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Conceptual Content</label>
                <textarea
                  required
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="Describe the paradigm shift..."
                  rows={8}
                  className="w-full px-6 py-5 bg-slate-50 dark:bg-slate-800 border-none rounded-[2rem] focus:ring-4 focus:ring-indigo-500/5 resize-none font-medium text-slate-800 dark:text-slate-100 placeholder:text-slate-300 dark:placeholder:text-slate-600 leading-relaxed"
                />
              </div>
              <button
                type="submit"
                className="w-full py-5 bg-indigo-600 text-white font-black rounded-2xl hover:bg-indigo-700 transition-all shadow-2xl shadow-indigo-100 dark:shadow-none active:scale-[0.98] uppercase tracking-widest text-xs"
              >
                Archive Concept
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-12">
            <AnimatePresence mode="popLayout">
              {notes.length > 0 ? notes.map((note, idx) => (
                <motion.div
                  key={note.id}
                  layout
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ delay: idx * 0.05 }}
                  className="p-8 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[2.5rem] shadow-sm hover:shadow-xl hover:border-indigo-100 dark:hover:border-indigo-900 transition-all relative group flex flex-col min-h-[240px]"
                >
                  <div className="flex justify-between items-start mb-6">
                     <div className="w-10 h-1 bg-indigo-600 rounded-full" />
                     <div className="flex gap-2">
                       {!note.aiSummary && (
                         <button
                           onClick={() => handleEnrich(note)}
                           disabled={isEnriching === note.id}
                           className="p-2 opacity-0 group-hover:opacity-100 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-xl transition-all"
                           title="AI Enrich"
                         >
                           {isEnriching === note.id ? (
                             <Loader2 className="w-4 h-4 animate-spin" />
                           ) : (
                             <Sparkles className="w-4 h-4" />
                           )}
                         </button>
                       )}
                       <button 
                         onClick={() => deleteNote(note.id!)}
                         className="p-2 opacity-0 group-hover:opacity-100 bg-rose-50 dark:bg-rose-900/30 text-rose-500 dark:text-rose-400 rounded-xl transition-all"
                       >
                         <Trash2 className="w-4 h-4" />
                       </button>
                     </div>
                  </div>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">{note.content}</p>
                  
                  {note.aiSummary && (
                    <div className="mt-6 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-indigo-50 dark:border-indigo-900/20">
                      <div className="flex items-center gap-2 mb-2">
                        <Zap className="w-3 h-3 text-indigo-600" />
                        <span className="text-[9px] font-black uppercase tracking-widest text-indigo-600">AI Summary</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 font-medium italic">"{note.aiSummary}"</p>
                      {note.insights && note.insights.length > 0 && (
                        <div className="mt-4 space-y-2">
                          {note.insights.map((insight, i) => (
                            <div key={i} className="flex items-start gap-2">
                              <Check className="w-3 h-3 text-emerald-500 shrink-0 mt-0.5" />
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">{insight}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2">
                    {note.tags?.map(tag => (
                      <span key={tag} className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[8px] font-black uppercase tracking-widest rounded-md">
                        #{tag}
                      </span>
                    ))}
                  </div>

                  <div className="mt-auto pt-6 border-t border-slate-50 dark:border-slate-800 flex items-center justify-between text-[9px] font-black text-slate-300 dark:text-slate-600 uppercase tracking-widest">
                     <span>{note.createdAt ? format(parseFirestoreDate(note.createdAt), 'MMM d, yyyy') : 'Recently Filed'}</span>
                     <div className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800" />
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800" />
                     </div>
                  </div>
                </motion.div>
              )) : (
                <div className="col-span-full text-center py-32 bg-white dark:bg-slate-900 rounded-[3rem] border border-dashed border-slate-200 dark:border-slate-800">
                  <div className="w-20 h-20 bg-slate-50 dark:bg-slate-800 rounded-3xl flex items-center justify-center mx-auto mb-6 -rotate-6">
                      <Lightbulb className="w-10 h-10 text-slate-200 dark:text-slate-700" />
                   </div>
                  <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Archive Depleted</p>
                </div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
