import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  linkWithPopup,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import {
  get,
  getDatabase,
  onValue,
  ref,
  runTransaction,
  set,
  update,
  type Database,
} from 'firebase/database';
import defaultAppletConfig from '../../firebase-applet-config.json';
import type { UserProfile } from '../types/game';

/**
 * Firebase Configuration
 * --------------------------------------------------------------------------
 * To point ChaarYaar at your own Firebase project:
 * 1. Go to Firebase Console -> Project Settings -> General -> Your apps (Web)
 * 2. Copy your config values into `.env` using the VITE_FIREBASE_* keys below.
 * 3. Copy your Realtime Database URL from Build -> Realtime Database.
 *
 * If VITE_FIREBASE_* variables are omitted, the app falls back to the
 * pre-provisioned `firebase-applet-config.json` automatically.
 */
const env = import.meta.env;

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || defaultAppletConfig.apiKey,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || defaultAppletConfig.authDomain,
  projectId: env.VITE_FIREBASE_PROJECT_ID || defaultAppletConfig.projectId,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || defaultAppletConfig.storageBucket,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || defaultAppletConfig.messagingSenderId,
  appId: env.VITE_FIREBASE_APP_ID || defaultAppletConfig.appId,
  // Paste your Realtime Database URL in .env as VITE_FIREBASE_DATABASE_URL
  databaseURL: env.VITE_FIREBASE_DATABASE_URL || '',
};

const app = initializeApp(firebaseConfig);

// Firestore (powers the Global Leaderboard)
export const db = getFirestore(app, defaultAppletConfig.firestoreDatabaseId);

// Firebase Authentication (Anonymous + Optional Google Sign-In)
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Firebase Realtime Database (powers Live Multiplayer Rooms, Signaling, Private Hands & Music Sync)
export const isRtdbConfigured = Boolean(firebaseConfig.databaseURL && firebaseConfig.databaseURL.startsWith('https://'));

export let rtdb: Database | null = null;
try {
  const effectiveDbUrl =
    firebaseConfig.databaseURL ||
    `https://${firebaseConfig.projectId}-default-rtdb.firebaseio.com`;
  rtdb = getDatabase(app, effectiveDbUrl);
} catch {
  rtdb = null;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

/**
 * Ensures the player has a persistent Firebase Auth UID (Anonymous Auth)
 * so they can join multiplayer rooms instantly without a login gate.
 * Falls back silently if Anonymous Auth is not yet enabled in Firebase Console.
 */
export async function ensureAnonymousAuth(): Promise<User | null> {
  if (auth.currentUser) return auth.currentUser;
  try {
    const cred = await signInAnonymously(auth);
    return cred.user;
  } catch (err) {
    console.warn('Anonymous Auth not enabled or unavailable:', err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Optional Google Sign-In. If currently signed in anonymously, attempts to
 * link the Google account to preserve the same UID and Realtime DB coin wallet.
 */
export async function signInWithGoogle() {
  if (auth.currentUser?.isAnonymous) {
    try {
      return await linkWithPopup(auth.currentUser, googleProvider);
    } catch {
      // Account may already exist; fall through to standard Google sign-in
    }
  }
  return signInWithPopup(auth, googleProvider);
}

export async function signOutFirebase() {
  return signOut(auth);
}

/* -------------------------------------------------------------------------- */
/* Realtime Database: /users/{uid} Profile & Atomic Coin Transactions         */
/* -------------------------------------------------------------------------- */

export interface RtdbUserProfile {
  username: string;
  avatarId: string;
  coins: number;
  updatedAt: number;
  lastRewardAt?: number;
}

export async function ensureRtdbUserProfile(uid: string, localProfile: UserProfile): Promise<RtdbUserProfile | null> {
  if (!rtdb) return null;
  try {
    const userRef = ref(rtdb, `users/${uid}`);
    const snap = await get(userRef);
    if (!snap.exists()) {
      const initial: RtdbUserProfile = {
        username: localProfile.username.slice(0, 24) || 'PlayerOne',
        avatarId: localProfile.avatarId,
        coins: Math.max(0, Math.round(localProfile.coins)),
        updatedAt: Date.now(),
        lastRewardAt: 0,
      };
      await set(userRef, initial);
      return initial;
    }
    return snap.val() as RtdbUserProfile;
  } catch {
    return null;
  }
}

export async function updateRtdbUserIdentity(uid: string, partial: { username?: string; avatarId?: string }): Promise<void> {
  if (!rtdb) return;
  try {
    const userRef = ref(rtdb, `users/${uid}`);
    await update(userRef, {
      ...(partial.username ? { username: partial.username.slice(0, 24) } : {}),
      ...(partial.avatarId ? { avatarId: partial.avatarId } : {}),
      updatedAt: Date.now(),
    });
  } catch {
    // Graceful offline fallback
  }
}

export function subscribeRtdbUserCoins(uid: string, cb: (coins: number) => void): () => void {
  if (!rtdb) return () => {};
  const coinsRef = ref(rtdb, `users/${uid}/coins`);
  return onValue(
    coinsRef,
    (snap) => {
      const val = snap.val();
      if (typeof val === 'number' && Number.isFinite(val)) {
        cb(Math.max(0, Math.round(val)));
      }
    },
    () => {
      // Ignore permission/offline errors in local fallback mode
    }
  );
}

/**
 * Atomic coin balance transaction at `/users/{uid}/coins`.
 * Positive delta = reward/payout; negative delta = match entry fee / bet.
 * Prevents negative balances and enforces per-transaction sanity limits.
 */
export async function runAtomicCoinTransaction(
  uid: string,
  delta: number,
  options?: { isAdReward?: boolean; fallbackStartingCoins?: number }
): Promise<{ committed: boolean; newBalance: number | null; reason?: string }> {
  if (!rtdb || !uid) {
    return { committed: false, newBalance: null, reason: 'offline' };
  }
  const rounded = Math.round(delta);
  if (Math.abs(rounded) > 5000 && rounded > 0) {
    return { committed: false, newBalance: null, reason: 'reward_cap_exceeded' };
  }

  try {
    const coinsRef = ref(rtdb, `users/${uid}/coins`);
    const result = await runTransaction(coinsRef, (currentVal) => {
      const base =
        typeof currentVal === 'number' && Number.isFinite(currentVal)
          ? currentVal
          : options?.fallbackStartingCoins ?? 2000;
      const next = base + rounded;
      if (next < 0) {
        return; // Abort transaction if insufficient balance
      }
      return Math.min(10_000_000, Math.round(next));
    });

    if (result.committed) {
      if (options?.isAdReward) {
        await update(ref(rtdb, `users/${uid}`), {
          lastRewardAt: Date.now(),
          updatedAt: Date.now(),
        }).catch(() => {});
      }
      return { committed: true, newBalance: result.snapshot.val() as number };
    }
    return { committed: false, newBalance: result.snapshot.val() as number | null, reason: 'insufficient_funds' };
  } catch {
    return { committed: false, newBalance: null, reason: 'rtdb_unavailable' };
  }
}
