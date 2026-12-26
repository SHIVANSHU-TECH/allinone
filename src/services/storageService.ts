import type { AdAnalyticsState, PlaylistTrack, UserProfile } from '../types/game';

const KEYS = {
  PROFILE: 'chaaryaar_profile_v1',
  LEGACY_PROFILE: 'playhub_social_profile_v1',
  PLAYLIST: 'chaaryaar_playlist_v1',
  AD_ANALYTICS: 'chaaryaar_ad_analytics_v1',
  MUSIC_PREFS: 'chaaryaar_music_prefs_v1',
  NOTIFY_LIST: 'chaaryaar_notify_games_v1',
};

export const BUILTIN_TRACKS: PlaylistTrack[] = [
  {
    id: 'synth-midnight-groove',
    title: 'Midnight Groove',
    artist: 'ChaarYaar Lounge',
    durationSec: 120,
    source: 'synth',
    synthPatternId: 'midnight-groove',
  },
  {
    id: 'synth-amber-lounge',
    title: 'Amber Lounge',
    artist: 'Velvet Beats',
    durationSec: 135,
    source: 'synth',
    synthPatternId: 'amber-lounge',
  },
  {
    id: 'synth-emerald-rush',
    title: 'Emerald Rush',
    artist: 'Club Table Sessions',
    durationSec: 112,
    source: 'synth',
    synthPatternId: 'emerald-rush',
  },
  {
    id: 'synth-violet-drift',
    title: 'Violet Drift',
    artist: 'Afterhours FM',
    durationSec: 128,
    source: 'synth',
    synthPatternId: 'violet-drift',
  },
];

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekKey(date = new Date()): string {
  const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export const DEFAULT_PROFILE: UserProfile = {
  username: 'PlayerOne',
  avatarId: 'amber-ace',
  coins: 2000,
  totalWins: 0,
  totalMatches: 0,
  mudoWins: 0,
  onuWins: 0,
  meriPattiWins: 0,
  dailyWins: 0,
  dailyCoinsDelta: 0,
  dailyKey: getTodayKey(),
  weeklyWins: 0,
  weeklyCoinsDelta: 0,
  weeklyKey: getWeekKey(),
  sfxEnabled: true,
  lastSpinDate: null,
  streakDay: 0,
  lastStreakClaimDate: null,
  history: [],
};

export const DEFAULT_AD_ANALYTICS: AdAnalyticsState = {
  rewardedImpressions: 0,
  interstitialImpressions: 0,
  bannerImpressions: 0,
  totalCoinsFromAds: 0,
  matchesSinceInterstitial: 0,
  lastInterstitialAt: 0,
  rewardedEcpm: 14.5,
  interstitialEcpm: 8.2,
  bannerEcpm: 2.1,
};

export function getYesterdayKey(): string {
  const now = new Date();
  now.setDate(now.getDate() - 1);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadProfile(): UserProfile {
  const today = getTodayKey();
  const week = getWeekKey();
  try {
    const raw = localStorage.getItem(KEYS.PROFILE) ?? localStorage.getItem(KEYS.LEGACY_PROFILE);
    if (!raw) return { ...DEFAULT_PROFILE, dailyKey: today, weeklyKey: week };
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    const sameDay = parsed.dailyKey === today;
    const sameWeek = parsed.weeklyKey === week;
    return {
      ...DEFAULT_PROFILE,
      ...parsed,
      coins: typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) ? Math.max(0, Math.round(parsed.coins)) : DEFAULT_PROFILE.coins,
      mudoWins: typeof parsed.mudoWins === 'number' ? Math.max(0, Math.round(parsed.mudoWins)) : 0,
      onuWins: typeof parsed.onuWins === 'number' ? Math.max(0, Math.round(parsed.onuWins)) : 0,
      meriPattiWins: typeof parsed.meriPattiWins === 'number' ? Math.max(0, Math.round(parsed.meriPattiWins)) : 0,
      dailyWins: sameDay && typeof parsed.dailyWins === 'number' ? Math.max(0, Math.round(parsed.dailyWins)) : 0,
      dailyCoinsDelta: sameDay && typeof parsed.dailyCoinsDelta === 'number' ? Math.round(parsed.dailyCoinsDelta) : 0,
      dailyKey: today,
      weeklyWins: sameWeek && typeof parsed.weeklyWins === 'number' ? Math.max(0, Math.round(parsed.weeklyWins)) : 0,
      weeklyCoinsDelta: sameWeek && typeof parsed.weeklyCoinsDelta === 'number' ? Math.round(parsed.weeklyCoinsDelta) : 0,
      weeklyKey: week,
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 30) : [],
    };
  } catch {
    return { ...DEFAULT_PROFILE, dailyKey: today, weeklyKey: week };
  }
}

export function saveProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(KEYS.PROFILE, JSON.stringify({ ...profile, history: profile.history.slice(0, 30) }));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function loadCustomTracks(): PlaylistTrack[] {
  try {
    const raw = localStorage.getItem(KEYS.PLAYLIST);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PlaylistTrack[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((track) => {
      if (track.source === 'file') {
        // Blob URLs don't survive page reloads; mark so UI prompts cleanly
        return { ...track, url: undefined, fileMissingOnReload: true };
      }
      return track;
    });
  } catch {
    return [];
  }
}

export function saveCustomTracks(tracks: PlaylistTrack[]): void {
  try {
    const serializable = tracks
      .filter((t) => t.isCustom)
      .map((t) => (t.source === 'file' ? { ...t, url: undefined } : t));
    localStorage.setItem(KEYS.PLAYLIST, JSON.stringify(serializable));
  } catch {
    // ignore
  }
}

export function loadAdAnalytics(): AdAnalyticsState {
  try {
    const raw = localStorage.getItem(KEYS.AD_ANALYTICS);
    if (!raw) return { ...DEFAULT_AD_ANALYTICS };
    const parsed = JSON.parse(raw) as Partial<AdAnalyticsState>;
    return { ...DEFAULT_AD_ANALYTICS, ...parsed };
  } catch {
    return { ...DEFAULT_AD_ANALYTICS };
  }
}

export function saveAdAnalytics(state: AdAnalyticsState): void {
  try {
    localStorage.setItem(KEYS.AD_ANALYTICS, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function loadMusicPrefs(): { volume: number; mode: 'solo' | 'sync' } {
  try {
    const raw = localStorage.getItem(KEYS.MUSIC_PREFS);
    if (!raw) return { volume: 0.45, mode: 'sync' };
    const parsed = JSON.parse(raw) as { volume?: number; mode?: 'solo' | 'sync' };
    return {
      volume: typeof parsed.volume === 'number' ? Math.min(1, Math.max(0, parsed.volume)) : 0.45,
      mode: parsed.mode === 'solo' ? 'solo' : 'sync',
    };
  } catch {
    return { volume: 0.45, mode: 'sync' };
  }
}

export function saveMusicPrefs(prefs: { volume: number; mode: 'solo' | 'sync' }): void {
  try {
    localStorage.setItem(KEYS.MUSIC_PREFS, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function loadNotifyList(): string[] {
  try {
    const raw = localStorage.getItem(KEYS.NOTIFY_LIST);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveNotifyList(ids: string[]): void {
  try {
    localStorage.setItem(KEYS.NOTIFY_LIST, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function generateRoomCode(): string {
  const digits = '0123456789';
  let num = '';
  for (let i = 0; i < 4; i++) {
    num += digits[Math.floor(Math.random() * digits.length)];
  }
  return `CY-${num}`;
}

export function clearAllSavedData(): void {
  try {
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}
