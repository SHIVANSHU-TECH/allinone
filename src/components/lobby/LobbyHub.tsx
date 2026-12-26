import { Gift, KeyRound, Play, Trophy, Users } from 'lucide-react';
import { GAME_IMAGES, STAKE_TIERS, type GameId, type RoomMode, type UserProfile } from '../../types/game';
import { getTodayKey } from '../../services/storageService';
import { SafeImage } from '../ui/SafeImage';
import { BannerAdSlot } from '../modals/AdModals';

interface LobbyHubProps {
  profile: UserProfile;
  onOpenGameSetup: (gameId: GameId, mode: RoomMode) => void;
  onOpenDailyRewards: () => void;
  onOpenRewardedAd: () => void;
  onOpenLeaderboard: () => void;
}

const FEATURED_GAMES: Array<{
  id: GameId;
  title: string;
  subtitle: string;
  meta: string;
  accent: string;
  fallbackGradient: string;
}> = [
  {
    id: 'mudo',
    title: 'Mudo King',
    subtitle: 'Roll sixes, claim safe stars, capture rivals, and race all four tokens home.',
    meta: 'Board & Dice · 4 Players · Pool up to 2,000',
    accent: 'text-amber-300',
    fallbackGradient: 'from-amber-950 via-slate-900 to-rose-950',
  },
  {
    id: 'onu',
    title: 'ONU',
    subtitle: 'Match colors, trigger Skip, Reverse, and Wild +4 swaps, and shout ONU before your last card.',
    meta: 'Card Shedding · 108-Card Deck · 4 Players',
    accent: 'text-violet-300',
    fallbackGradient: 'from-violet-950 via-slate-900 to-sky-950',
  },
  {
    id: 'meri-patti',
    title: 'Meri Patti',
    subtitle: 'Play Blind or Seen, raise Chaal, request Sideshow, and reveal the winning 3-card hand.',
    meta: '3-Card Poker · Virtual Coins · Trail to High Card',
    accent: 'text-emerald-300',
    fallbackGradient: 'from-emerald-950 via-slate-900 to-slate-950',
  },
];

export function LobbyHub({
  profile,
  onOpenGameSetup,
  onOpenDailyRewards,
  onOpenRewardedAd,
  onOpenLeaderboard,
}: LobbyHubProps) {
  const todayKey = getTodayKey();
  const hasDailyReward = profile.lastSpinDate !== todayKey || profile.lastStreakClaimDate !== todayKey;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-6 sm:px-6 lg:py-8">
      {/* Hero Showcase */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 shadow-2xl">
        <SafeImage
          src={GAME_IMAGES.hero}
          alt="PlayHub Social Midnight Club gaming lounge"
          className="absolute inset-0 h-full w-full object-cover"
          fallbackGradient="from-[#131827] via-[#0e1726] to-[#1a1330]"
        />
        <div className="relative z-10 flex flex-col justify-between gap-6 bg-gradient-to-r from-[#090b12]/95 via-[#090b12]/78 to-[#090b12]/40 p-6 sm:p-10 lg:flex-row lg:items-end">
          <div className="max-w-xl">
            <p className="text-xs font-medium tracking-wide text-amber-300">
              Midnight Club Lounge
              <span aria-hidden="true"> · </span>
              Voice, Video &amp; Synced Music
            </p>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white text-balance sm:text-4xl lg:text-5xl">
              Three classics. One table.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
              Play Mudo King, ONU, and Meri Patti with smart AI bots or private room codes, live audio/video chat, and your shared virtual coin wallet.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={onOpenDailyRewards}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/25 transition hover:bg-amber-400 whitespace-nowrap"
            >
              <Gift className="h-4 w-4" />
              <span>{hasDailyReward ? 'Claim Daily Bonus' : 'Daily Rewards'}</span>
            </button>
            <button
              onClick={onOpenLeaderboard}
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/15 whitespace-nowrap"
            >
              <Trophy className="h-4 w-4 text-amber-300" />
              <span>Rankings</span>
            </button>
            <button
              onClick={() => onOpenGameSetup('mudo', 'instant')}
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/15 whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Quick Play</span>
            </button>
          </div>
        </div>
      </section>

      {/* Featured Games Grid */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Featured Tables</h2>
            <p className="text-sm text-slate-400">
              Casual ({STAKE_TIERS.casual.entryFee.mudo}) · Standard ({STAKE_TIERS.standard.entryFee.mudo}) · High Roller ({STAKE_TIERS['high-roller'].entryFee.mudo}) stakes available
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {FEATURED_GAMES.map((game) => (
            <article
              key={game.id}
              className="group flex flex-col overflow-hidden rounded-2xl glass-card transition duration-200 hover:-translate-y-1 hover:border-amber-400/30"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-900">
                <SafeImage
                  src={GAME_IMAGES[game.id]}
                  alt={`${game.title} tabletop showcase`}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  fallbackGradient={game.fallbackGradient}
                  fallbackLabel={game.title}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0e121d] to-transparent" />
              </div>

              <div className="flex flex-1 flex-col gap-3 p-5">
                <div>
                  <div className={`text-[11px] font-medium ${game.accent}`}>{game.meta}</div>
                  <h3 className="mt-1 font-display text-xl font-bold text-white">{game.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{game.subtitle}</p>
                </div>

                <div className="mt-auto flex flex-col gap-2 pt-3">
                  <button
                    onClick={() => onOpenGameSetup(game.id, 'instant')}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400 whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Play vs Bots</span>
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => onOpenGameSetup(game.id, 'private-host')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.12] whitespace-nowrap"
                    >
                      <Users className="h-3.5 w-3.5 text-violet-300" />
                      <span>Create Room</span>
                    </button>
                    <button
                      onClick={() => onOpenGameSetup(game.id, 'private-join')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.12] whitespace-nowrap"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-emerald-300" />
                      <span>Join Code</span>
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Bottom Banner Ad Slot */}
      <section className="pt-2 pb-4">
        <BannerAdSlot onWatchRewarded={onOpenRewardedAd} />
      </section>
    </main>
  );
}
