import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import type {
  ReaderSettings,
  ReadingProgress,
  RitualState,
  SavedCardEntry,
} from '@/types/folio';

const FIREBASE_CONFIG = {
  projectId: 'folio-books-flow-2026',
  appId: '1:395181456681:web:d4e1345bf7a23498144b38',
  storageBucket: 'folio-books-flow-2026.firebasestorage.app',
  apiKey: 'AIzaSyB3b5_bSkOlchsve6wR7PdUYq3L37XRNAg',
  authDomain: 'folio-books-flow-2026.firebaseapp.com',
  messagingSenderId: '395181456681',
};

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

export function getGoodscrollFirebaseApp(): FirebaseApp | null {
  try {
    if (!appInstance) {
      appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
    }
    return appInstance;
  } catch {
    return null;
  }
}

function ensureFirebase(): { auth: Auth; db: Firestore } | null {
  try {
    const app = getGoodscrollFirebaseApp();
    if (!app) return null;
    if (!authInstance) authInstance = getAuth(app);
    if (!dbInstance) dbInstance = getFirestore(app);
    return { auth: authInstance, db: dbInstance };
  } catch {
    return null;
  }
}

export interface GoodscrollUserProfile {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

function toProfile(user: User | null): GoodscrollUserProfile | null {
  if (!user) return null;
  return {
    uid: user.uid,
    displayName: user.displayName,
    email: user.email,
    photoURL: user.photoURL,
  };
}

export function observeGoodscrollAuth(
  callback: (user: GoodscrollUserProfile | null) => void
): () => void {
  const ctx = ensureFirebase();
  if (!ctx) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(ctx.auth, (user) => {
    callback(toProfile(user));
  });
}

export async function signInWithGoogleAccount(): Promise<GoodscrollUserProfile> {
  const ctx = ensureFirebase();
  if (!ctx) {
    throw new Error('Cloud sync is currently unavailable.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(ctx.auth, provider);
  const profile = toProfile(cred.user);
  if (!profile) throw new Error('Sign-in did not return a user profile.');
  return profile;
}

export async function signOutGoogleAccount(): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx) return;
  await signOut(ctx.auth);
}

export interface CloudUserSnapshot {
  settings?: ReaderSettings;
  ritual?: RitualState;
  progress: Record<string, ReadingProgress>;
  savedCards: SavedCardEntry[];
}

export async function pullCloudUserState(uid: string): Promise<CloudUserSnapshot | null> {
  const ctx = ensureFirebase();
  if (!ctx) return null;

  try {
    const [userSnap, ritualSnap, progSnap, savedSnap] = await Promise.all([
      getDoc(doc(ctx.db, 'users', uid)),
      getDoc(doc(ctx.db, 'users', uid, 'ritual', 'state')),
      getDocs(collection(ctx.db, 'users', uid, 'progress')),
      getDocs(collection(ctx.db, 'users', uid, 'savedCards')),
    ]);

    const settings = userSnap.exists()
      ? (userSnap.data()?.settings as ReaderSettings | undefined)
      : undefined;

    const ritual = ritualSnap.exists() ? (ritualSnap.data() as RitualState) : undefined;

    const progress: Record<string, ReadingProgress> = {};
    progSnap.forEach((d) => {
      const row = d.data() as ReadingProgress;
      if (row && typeof row.bookId === 'string') {
        progress[row.bookId] = row;
      }
    });

    const savedCards: SavedCardEntry[] = [];
    savedSnap.forEach((d) => {
      const row = d.data() as SavedCardEntry;
      if (row && typeof row.id === 'string') {
        savedCards.push(row);
      }
    });

    return { settings, ritual, progress, savedCards };
  } catch {
    return null;
  }
}

export async function pushCloudSettings(uid: string, settings: ReaderSettings): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx) return;
  try {
    await setDoc(
      doc(ctx.db, 'users', uid),
      { settings, updatedAt: Date.now() },
      { merge: true }
    );
  } catch {
    // Silent offline fallback
  }
}

export async function pushCloudRitual(uid: string, ritual: RitualState): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx) return;
  try {
    await setDoc(doc(ctx.db, 'users', uid, 'ritual', 'state'), {
      dailyGoal: ritual.dailyGoal,
      dailyCounts: ritual.dailyCounts,
      dailyMinutes: ritual.dailyMinutes,
      currentStreak: ritual.currentStreak,
      longestStreak: ritual.longestStreak,
      updatedAt: ritual.updatedAt,
    });
  } catch {
    // Silent offline fallback
  }
}

export async function pushCloudProgress(uid: string, progress: ReadingProgress): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx) return;
  try {
    await setDoc(doc(ctx.db, 'users', uid, 'progress', progress.bookId), progress);
  } catch {
    // Silent offline fallback
  }
}

export async function pushCloudSavedCard(uid: string, entry: SavedCardEntry): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx) return;
  try {
    const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '_');
    await setDoc(doc(ctx.db, 'users', uid, 'savedCards', safeId), entry);
  } catch {
    // Silent offline fallback
  }
}

export async function removeCloudSavedCard(uid: string, entryId: string): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx) return;
  try {
    const safeId = entryId.replace(/[^a-zA-Z0-9_-]/g, '_');
    await deleteDoc(doc(ctx.db, 'users', uid, 'savedCards', safeId));
  } catch {
    // Silent offline fallback
  }
}
