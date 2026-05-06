import { 
  collection, 
  doc, 
  addDoc, 
  deleteDoc, 
  getDoc,
  setDoc,
  writeBatch
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { OperationType, handleFirestoreError } from '../components/FirebaseProvider';

export async function moveToTrash(collectionName: string, docId: string, data: any) {
  if (!auth.currentUser) throw new Error('User not authenticated');

  try {
    // 1. Create trash record
    await addDoc(collection(db, 'trash'), {
      originalCollection: collectionName,
      originalId: docId,
      data: data,
      deletedAt: new Date().toISOString(),
      userId: auth.currentUser.uid
    });

    // 2. Delete original document
    await deleteDoc(doc(db, collectionName, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `move_to_trash/${collectionName}/${docId}`);
  }
}

export async function restoreFromTrash(trashId: string, originalCollection: string, originalId: string, data: any) {
  if (!auth.currentUser) throw new Error('User not authenticated');

  try {
    // 1. Restore to original collection
    await setDoc(doc(db, originalCollection, originalId), data);

    // 2. Delete from trash
    await deleteDoc(doc(db, 'trash', trashId));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `restore_from_trash/${trashId}`);
  }
}

export async function permanentDelete(trashId: string) {
  if (!auth.currentUser) throw new Error('User not authenticated');

  try {
    await deleteDoc(doc(db, 'trash', trashId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `permanent_delete/${trashId}`);
  }
}

export async function emptyTrash(userId: string, items: { id: string }[]) {
  if (!auth.currentUser || auth.currentUser.uid !== userId) throw new Error('Unauthorized');
  
  try {
    const batch = writeBatch(db);
    items.forEach(item => {
      batch.delete(doc(db, 'trash', item.id));
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'empty_trash');
  }
}
