import type { GameId } from '../types/game';

export type GameCatalogStatus = 'live' | 'coming-soon';

export interface GameRegistryEntry {
  id: string;
  playableId?: GameId;
  title: string;
  category: string;
  subtitle: string;
  meta: string;
  image: string;
  status: GameCatalogStatus;
  maxPlayers: number;
  hasLiveCall: boolean;
  hasSyncedMusic: boolean;
  accentText: string;
  accentRing: string;
  fallbackGradient: string;
  etaLabel?: string;
}

/**
 * Scalable 4-Player Game Hub Registry
 * --------------------------------------------------------------------------
 * To plug a new 4-player game into ChaarYaar:
 * 1. Add a config entry below with status: 'live' (or 'coming-soon').
 * 2. Wire its playableId component inside App.tsx when status is 'live'.
 * The lobby automatically displays badges, Call/Music icons, and actions.
 */
export const GAMES_REGISTRY: GameRegistryEntry[] = [
  {
    id: 'mudo',
    playableId: 'mudo',
    title: 'Mudo King',
    category: 'Board & Dice',
    subtitle: 'Roll sixes, claim safe stars, capture rivals, and race all four tokens home together.',
    meta: '4-Player Room · Ludo Classic · Pool up to 2,000 CYC',
    image: '/src/assets/images/game_mudo_king_1798262256624.jpg',
    status: 'live',
    maxPlayers: 4,
    hasLiveCall: true,
    hasSyncedMusic: true,
    accentText: 'text-[#FBBF24]',
    accentRing: 'hover:border-[#FBBF24]/45',
    fallbackGradient: 'from-amber-950 via-[#131A2B] to-rose-950',
  },
  {
    id: 'onu',
    playableId: 'onu',
    title: 'ONU',
    category: 'Card Shedding',
    subtitle: 'Match colors, unleash Skip, Reverse, and Wild +4 plays, and call ONU on your last card.',
    meta: '4-Player Room · 108-Card Deck · Fast Rounds',
    image: '/src/assets/images/game_onu_cards_1798262258667.jpg',
    status: 'live',
    maxPlayers: 4,
    hasLiveCall: true,
    hasSyncedMusic: true,
    accentText: 'text-[#FF5C8D]',
    accentRing: 'hover:border-[#FF5C8D]/45',
    fallbackGradient: 'from-pink-950 via-[#131A2B] to-indigo-950',
  },
  {
    id: 'meri-patti',
    playableId: 'meri-patti',
    title: 'Meri Patti',
    category: '3-Card Showdown',
    subtitle: 'Play Blind or Seen, raise Chaal, call Sideshow, and reveal the best 3-card hand for virtual CYC.',
    meta: '4-Player Room · Virtual CYC Only · Trail to High Card',
    image: '/src/assets/images/game_meri_patti_1798262257600.jpg',
    status: 'live',
    maxPlayers: 4,
    hasLiveCall: true,
    hasSyncedMusic: true,
    accentText: 'text-[#14B8A6]',
    accentRing: 'hover:border-[#14B8A6]/45',
    fallbackGradient: 'from-teal-950 via-[#131A2B] to-slate-950',
  },
  {
    id: 'carrom-adda',
    title: 'Carrom Adda',
    category: 'Striker Board · 2v2',
    subtitle: 'Team up in 2v2 pairs, pocket the red queen, and line up smooth physics-driven striker shots.',
    meta: '4-Player Room · 2v2 Co-op · Coming Soon',
    image: '/src/assets/images/game_carrom_adda_1798264191112.jpg',
    status: 'coming-soon',
    maxPlayers: 4,
    hasLiveCall: true,
    hasSyncedMusic: true,
    accentText: 'text-[#FBBF24]',
    accentRing: 'hover:border-[#1E293B]',
    fallbackGradient: 'from-amber-950/60 via-[#131A2B] to-slate-950',
    etaLabel: 'Next Drop',
  },
  {
    id: 'callbreak-pro',
    title: 'Callbreak Pro',
    category: 'Trick-Taking Cards',
    subtitle: 'Bid your spades smartly across 5 tense rounds with friends and master the classic 4-player showdown.',
    meta: '4-Player Room · 52-Card Classic · Coming Soon',
    image: '/src/assets/images/game_callbreak_pro_1798264188942.jpg',
    status: 'coming-soon',
    maxPlayers: 4,
    hasLiveCall: true,
    hasSyncedMusic: true,
    accentText: 'text-[#818CF8]',
    accentRing: 'hover:border-[#1E293B]',
    fallbackGradient: 'from-indigo-950/70 via-[#131A2B] to-slate-950',
    etaLabel: 'In Development',
  },
  {
    id: 'chaar-chaukdi',
    title: 'Chaar Chaukdi',
    category: 'Bluff & Strategy',
    subtitle: 'An original high-energy 4-friend bluff and deduction party game built specifically for voice rooms.',
    meta: '4-Player Room · Party Bluff · Coming Soon',
    image: '/src/assets/images/game_chaar_chaukdi_1798264189184.jpg',
    status: 'coming-soon',
    maxPlayers: 4,
    hasLiveCall: true,
    hasSyncedMusic: true,
    accentText: 'text-[#FF5C8D]',
    accentRing: 'hover:border-[#1E293B]',
    fallbackGradient: 'from-rose-950/60 via-[#131A2B] to-indigo-950',
    etaLabel: 'Roadmap',
  },
];

export const LIVE_GAMES = GAMES_REGISTRY.filter((g) => g.status === 'live');
export const COMING_SOON_GAMES = GAMES_REGISTRY.filter((g) => g.status === 'coming-soon');
