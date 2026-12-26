export type GameId = 'mudo' | 'onu' | 'meri-patti';

export type StakeTierId = 'casual' | 'standard' | 'high-roller';

export type RoomMode = 'instant' | 'private-host' | 'private-join';

export interface StakeTier {
  id: StakeTierId;
  label: string;
  description: string;
  botDifficulty: 'easy' | 'medium' | 'hard';
  entryFee: Record<GameId, number>;
  prizeMultiplier: number; // for Mudo & ONU winner pool
  meriPattiBoot: number;
  meriPattiMaxChaal: number;
}

export const STAKE_TIERS: Record<StakeTierId, StakeTier> = {
  casual: {
    id: 'casual',
    label: 'Casual',
    description: 'Relaxed pace & friendly bots',
    botDifficulty: 'easy',
    entryFee: { mudo: 100, onu: 100, 'meri-patti': 20 },
    prizeMultiplier: 4,
    meriPattiBoot: 20,
    meriPattiMaxChaal: 320,
  },
  standard: {
    id: 'standard',
    label: 'Standard',
    description: 'Balanced stakes & smart strategy',
    botDifficulty: 'medium',
    entryFee: { mudo: 250, onu: 250, 'meri-patti': 50 },
    prizeMultiplier: 4,
    meriPattiBoot: 50,
    meriPattiMaxChaal: 800,
  },
  'high-roller': {
    id: 'high-roller',
    label: 'High Roller',
    description: 'Big prize pools & sharp AI',
    botDifficulty: 'hard',
    entryFee: { mudo: 500, onu: 500, 'meri-patti': 100 },
    prizeMultiplier: 4,
    meriPattiBoot: 100,
    meriPattiMaxChaal: 1600,
  },
};

export interface AvatarPreset {
  id: string;
  label: string;
  initials: string;
  bgFrom: string;
  bgTo: string;
  accent: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'amber-ace', label: 'Amber Ace', initials: 'AA', bgFrom: '#92400e', bgTo: '#f59e0b', accent: '#fde68a' },
  { id: 'emerald-vip', label: 'Emerald VIP', initials: 'EV', bgFrom: '#065f46', bgTo: '#10b981', accent: '#a7f3d0' },
  { id: 'violet-nova', label: 'Violet Nova', initials: 'VN', bgFrom: '#4c1d95', bgTo: '#8b5cf6', accent: '#ddd6fe' },
  { id: 'crimson-king', label: 'Crimson King', initials: 'CK', bgFrom: '#7f1d1d', bgTo: '#ef4444', accent: '#fecaca' },
  { id: 'slate-shark', label: 'Slate Shark', initials: 'SS', bgFrom: '#1e293b', bgTo: '#64748b', accent: '#e2e8f0' },
  { id: 'teal-pulse', label: 'Teal Pulse', initials: 'TP', bgFrom: '#115e59', bgTo: '#14b8a6', accent: '#99f6e4' },
];

export interface MatchRecord {
  id: string;
  gameId: GameId;
  gameName: string;
  stakeTier: StakeTierId;
  won: boolean;
  delta: number;
  summary: string;
  timestamp: number;
}

export interface UserProfile {
  username: string;
  avatarId: string;
  coins: number;
  totalWins: number;
  totalMatches: number;
  mudoWins: number;
  onuWins: number;
  meriPattiWins: number;
  dailyWins: number;
  dailyCoinsDelta: number;
  dailyKey: string;
  weeklyWins: number;
  weeklyCoinsDelta: number;
  weeklyKey: string;
  sfxEnabled: boolean;
  lastSpinDate: string | null; // YYYY-MM-DD
  streakDay: number; // 0..6 (next day index to claim)
  lastStreakClaimDate: string | null; // YYYY-MM-DD
  history: MatchRecord[];
}

export type LeaderboardPeriod = 'daily' | 'weekly' | 'all-time';
export type LeaderboardMetric = 'coins' | 'wins';
export type LeaderboardGameFilter = 'all' | GameId;

export interface LeaderboardEntry {
  uid: string;
  username: string;
  avatarId: string;
  coins: number;
  totalWins: number;
  totalMatches: number;
  mudoWins: number;
  onuWins: number;
  meriPattiWins: number;
  dailyWins: number;
  dailyCoinsDelta: number;
  dailyKey: string;
  weeklyWins: number;
  weeklyCoinsDelta: number;
  weeklyKey: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoomChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  avatarId: string;
  isHuman: boolean;
  text: string;
  kind: 'text' | 'emoji' | 'system';
  timestamp: number;
}

export interface FloatingReaction {
  id: string;
  emoji: string;
  senderName: string;
  leftPct: number;
}

export interface RoomParticipant {
  id: string;
  name: string;
  avatarId: string;
  isHuman: boolean;
  isBot?: boolean;
  isHost?: boolean;
  ready?: boolean;
  online?: boolean;
  seatIndex?: number;
  seatColor?: string;
}

export interface ActiveRoomSession {
  gameId: GameId;
  roomCode: string;
  mode: RoomMode;
  stakeTier: StakeTierId;
  participants: RoomParticipant[];
  isOnline?: boolean;
  roomId?: string;
  hostUid?: string;
  localUid?: string;
  maxPlayers?: number;
}

export type PlaylistTrackSource = 'synth' | 'url' | 'file';

export interface PlaylistTrack {
  id: string;
  title: string;
  artist: string;
  durationSec: number;
  source: PlaylistTrackSource;
  url?: string;
  synthPatternId?: 'midnight-groove' | 'amber-lounge' | 'emerald-rush' | 'violet-drift';
  isCustom?: boolean;
  fileMissingOnReload?: boolean;
}

export interface AdAnalyticsState {
  rewardedImpressions: number;
  interstitialImpressions: number;
  bannerImpressions: number;
  totalCoinsFromAds: number;
  matchesSinceInterstitial: number;
  lastInterstitialAt: number;
  rewardedEcpm: number; // USD per 1000 impressions
  interstitialEcpm: number;
  bannerEcpm: number;
}

export const BOT_ROSTER: Array<{ id: string; name: string; avatarId: string }> = [
  { id: 'bot-aanya', name: 'Aanya', avatarId: 'emerald-vip' },
  { id: 'bot-rohan', name: 'Rohan', avatarId: 'violet-nova' },
  { id: 'bot-kabir', name: 'Kabir', avatarId: 'crimson-king' },
  { id: 'bot-maya', name: 'Maya', avatarId: 'teal-pulse' },
];

export const GAME_IMAGES: Record<GameId | 'hero', string> = {
  hero: '/src/assets/images/hero_midnight_club_1798262253995.jpg',
  mudo: '/src/assets/images/game_mudo_king_1798262256624.jpg',
  onu: '/src/assets/images/game_onu_cards_1798262258667.jpg',
  'meri-patti': '/src/assets/images/game_meri_patti_1798262257600.jpg',
};
