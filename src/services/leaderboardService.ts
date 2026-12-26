import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  LeaderboardEntry,
  LeaderboardGameFilter,
  LeaderboardMetric,
  LeaderboardPeriod,
  UserProfile,
} from '../types/game';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { getTodayKey, getWeekKey } from './storageService';

const COLLECTION = 'leaderboard';
const MAX_FETCH_LIMIT = 50;

function sanitizeUsername(name: string): string {
  const cleaned = name.trim().slice(0, 24);
  return cleaned.length > 0 ? cleaned : 'Player';
}

function sanitizeAvatarId(avatarId: string): string {
  const cleaned = avatarId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  return cleaned.length > 0 ? cleaned : 'amber-ace';
}

function clamp(val: number, min: number, max: number): number {
  const n = Math.round(Number.isFinite(val) ? val : 0);
  return Math.min(max, Math.max(min, n));
}

/**
 * Ensures numeric invariants enforced by firestore.rules always hold before writing:
 * - totalWins <= totalMatches
 * - mudoWins + onuWins + meriPattiWins <= totalWins
 * - dailyWins <= weeklyWins
 * - coins >= 0
 */
function buildValidatedPayload(uid: string, profile: UserProfile) {
  const dailyKey = getTodayKey();
  const weeklyKey = getWeekKey();

  const mudoWins = clamp(profile.mudoWins, 0, 1000000);
  const onuWins = clamp(profile.onuWins, 0, 1000000);
  const meriPattiWins = clamp(profile.meriPattiWins, 0, 1000000);
  const gameWinsSum = mudoWins + onuWins + meriPattiWins;

  const totalWins = clamp(Math.max(profile.totalWins, gameWinsSum), 0, 1000000);
  const totalMatches = clamp(Math.max(profile.totalMatches, totalWins), 0, 1000000);

  const rawDailyWins = profile.dailyKey === dailyKey ? clamp(profile.dailyWins, 0, 10000) : 0;
  const rawWeeklyWins = profile.weeklyKey === weeklyKey ? clamp(profile.weeklyWins, 0, 50000) : 0;
  const weeklyWins = Math.max(rawWeeklyWins, rawDailyWins);
  const dailyWins = Math.min(rawDailyWins, weeklyWins);

  const dailyCoinsDelta = profile.dailyKey === dailyKey ? clamp(profile.dailyCoinsDelta, -1000000, 10000000) : 0;
  const weeklyCoinsDelta = profile.weeklyKey === weeklyKey ? clamp(profile.weeklyCoinsDelta, -5000000, 50000000) : 0;

  return {
    uid,
    username: sanitizeUsername(profile.username),
    avatarId: sanitizeAvatarId(profile.avatarId),
    coins: clamp(profile.coins, 0, 100000000),
    totalWins,
    totalMatches,
    mudoWins,
    onuWins,
    meriPattiWins,
    dailyWins,
    dailyCoinsDelta,
    dailyKey,
    weeklyWins,
    weeklyCoinsDelta,
    weeklyKey,
  };
}

export async function syncPlayerLeaderboard(profile: UserProfile): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const uid = user.uid;
  const docPath = `${COLLECTION}/${uid}`;
  const payload = buildValidatedPayload(uid, profile);

  try {
    const ref = doc(db, COLLECTION, uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        username: payload.username,
        avatarId: payload.avatarId,
        coins: payload.coins,
        totalWins: payload.totalWins,
        totalMatches: payload.totalMatches,
        mudoWins: payload.mudoWins,
        onuWins: payload.onuWins,
        meriPattiWins: payload.meriPattiWins,
        dailyWins: payload.dailyWins,
        dailyCoinsDelta: payload.dailyCoinsDelta,
        dailyKey: payload.dailyKey,
        weeklyWins: payload.weeklyWins,
        weeklyCoinsDelta: payload.weeklyCoinsDelta,
        weeklyKey: payload.weeklyKey,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function fetchGlobalLeaderboard(
  period: LeaderboardPeriod,
  metric: LeaderboardMetric,
  gameFilter: LeaderboardGameFilter
): Promise<LeaderboardEntry[]> {
  try {
    const colRef = collection(db, COLLECTION);
    // Keep queries bounded (<= 50) and strictly satisfy rule checks (`coins >= 0`)
    const q = query(
      colRef,
      where('coins', '>=', 0),
      orderBy(
        metric === 'coins'
          ? period === 'daily'
            ? 'dailyCoinsDelta'
            : period === 'weekly'
            ? 'weeklyCoinsDelta'
            : 'coins'
          : period === 'daily'
          ? 'dailyWins'
          : period === 'weekly'
          ? 'weeklyWins'
          : gameFilter === 'mudo'
          ? 'mudoWins'
          : gameFilter === 'onu'
          ? 'onuWins'
          : gameFilter === 'meri-patti'
          ? 'meriPattiWins'
          : 'totalWins',
        'desc'
      ),
      limit(MAX_FETCH_LIMIT)
    );

    const snapshot = await getDocs(q);
    const items: LeaderboardEntry[] = [];
    snapshot.forEach((docSnap) => {
      items.push(docSnap.data() as LeaderboardEntry);
    });
    return sortAndFilterEntries(items, period, metric, gameFilter);
  } catch (error) {
    // Fallback to simple single-field coins query if composite index isn't built yet
    try {
      const colRef = collection(db, COLLECTION);
      const qFallback = query(
        colRef,
        where('coins', '>=', 0),
        orderBy('coins', 'desc'),
        limit(MAX_FETCH_LIMIT)
      );
      const snapshot = await getDocs(qFallback);
      const items: LeaderboardEntry[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as LeaderboardEntry);
      });
      return sortAndFilterEntries(items, period, metric, gameFilter);
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, COLLECTION);
    }
  }
}

export function sortAndFilterEntries(
  entries: LeaderboardEntry[],
  period: LeaderboardPeriod,
  metric: LeaderboardMetric,
  gameFilter: LeaderboardGameFilter
): LeaderboardEntry[] {
  const today = getTodayKey();
  const week = getWeekKey();

  const filtered = entries.filter((entry) => {
    if (period === 'daily') return entry.dailyKey === today;
    if (period === 'weekly') return entry.weeklyKey === week;
    return true;
  });

  const getScore = (e: LeaderboardEntry): number => {
    if (metric === 'coins') {
      if (period === 'daily') return e.dailyCoinsDelta;
      if (period === 'weekly') return e.weeklyCoinsDelta;
      return e.coins;
    }
    if (period === 'daily') return e.dailyWins;
    if (period === 'weekly') return e.weeklyWins;
    if (gameFilter === 'mudo') return e.mudoWins;
    if (gameFilter === 'onu') return e.onuWins;
    if (gameFilter === 'meri-patti') return e.meriPattiWins;
    return e.totalWins;
  };

  return [...filtered].sort((a, b) => {
    const diff = getScore(b) - getScore(a);
    if (diff !== 0) return diff;
    return b.coins - a.coins;
  });
}

export function getEntryDisplayScore(
  entry: LeaderboardEntry,
  period: LeaderboardPeriod,
  metric: LeaderboardMetric,
  gameFilter: LeaderboardGameFilter
): number {
  if (metric === 'coins') {
    if (period === 'daily') return entry.dailyCoinsDelta;
    if (period === 'weekly') return entry.weeklyCoinsDelta;
    return entry.coins;
  }
  if (period === 'daily') return entry.dailyWins;
  if (period === 'weekly') return entry.weeklyWins;
  if (gameFilter === 'mudo') return entry.mudoWins;
  if (gameFilter === 'onu') return entry.onuWins;
  if (gameFilter === 'meri-patti') return entry.meriPattiWins;
  return entry.totalWins;
}
