import { useState } from 'react';
import {
  Bell,
  BellRing,
  Gift,
  KeyRound,
  Lock,
  Music2,
  PhoneCall,
  Play,
  Trophy,
  Users,
} from 'lucide-react';
import { GAME_IMAGES, STAKE_TIERS, type GameId, type RoomMode, type UserProfile } from '../../types/game';
import { COMING_SOON_GAMES, LIVE_GAMES } from '../../data/gamesRegistry';
import { getTodayKey, loadNotifyList, saveNotifyList } from '../../services/storageService';
import { SafeImage } from '../ui/SafeImage';
import { BannerAdSlot } from '../modals/AdModals';
import { Logo } from '../ui/Logo';

interface LobbyHubProps {
  profile: UserProfile;
  onOpenGameSetup: (gameId: GameId, mode: RoomMode) => void;
  onOpenDailyRewards: () => void;
  onOpenRewardedAd: () => void;
  onOpenLeaderboard: () => void;
  onToast: (msg: string) => void;
}

export function LobbyHub({
  profile,
  onOpenGameSetup,
  onOpenDailyRewards,
  onOpenRewardedAd,
  onOpenLeaderboard,
  onToast,
}: LobbyHubProps) {
  const [notifiedIds, setNotifiedIds] = useState<string[]>(() => loadNotifyList());
  const todayKey = getTodayKey();
  const hasDailyReward =
    profile.lastSpinDate !== todayKey || profile.lastStreakClaimDate !== todayKey;

  const toggleNotify = (gameId: string, title: string) => {
    setNotifiedIds((prev) => {
      const exists = prev.includes(gameId);
      const next = exists ? prev.filter((id) => id !== gameId) : [...prev, gameId];
      saveNotifyList(next);
      onToast(
        exists
          ? `Removed ${title} launch alert.`
          : `We’ll notify you when ${title} drops on ChaarYaar!`
      );
      return next;
    });
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-6 sm:px-6 lg:py-8">
      {/* Hero Showcase */}
      <section className="relative overflow-hidden rounded-3xl border border-[#1E293B] shadow-2xl">
        <SafeImage
          src={GAME_IMAGES.hero}
          alt="ChaarYaar 4-player gaming lounge"
          className="absolute inset-0 h-full w-full object-cover"
          fallbackGradient="from-[#131A2B] via-[#0B0F1A] to-[#1E1B4B]"
        />
        <div className="relative z-10 flex flex-col justify-between gap-6 bg-gradient-to-r from-[#0B0F1A]/95 via-[#0B0F1A]/80 to-[#0B0F1A]/45 p-6 sm:p-10 lg:flex-row lg:items-end">
          <div className="max-w-xl">
            <p className="text-xs font-semibold tracking-wide text-[#FF5C8D]">
              Play. Call. Vibe.
              <span aria-hidden="true" className="text-slate-500"> · </span>
              <span className="text-[#14B8A6]">Live Voice, Video &amp; Synced Music</span>
            </p>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white text-balance sm:text-4xl lg:text-5xl">
              4 Friends. 1 Room.{' '}
              <span className="text-[#FBBF24]">Endless Vibes.</span>
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
              Gather your squad in a private <span className="font-mono text-[#FBBF24]">CY-</span> room or jump straight in against smart bots. Share live calls, synced playlists, and ChaarYaar Coins across every table.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={onOpenDailyRewards}
              className="inline-flex items-center gap-2 rounded-xl bg-[#FBBF24] px-5 py-3 text-sm font-bold text-[#0B0F1A] shadow-lg shadow-amber-500/20 transition hover:bg-[#FCD34D] whitespace-nowrap"
            >
              <Gift className="h-4 w-4" />
              <span>{hasDailyReward ? 'Claim Daily Bonus' : 'Daily Rewards'}</span>
            </button>
            <button
              onClick={onOpenLeaderboard}
              className="inline-flex items-center gap-2 rounded-xl bg-[#131A2B]/85 px-4 py-3 text-sm font-semibold text-white border border-[#1E293B] backdrop-blur-md transition hover:border-slate-600 whitespace-nowrap"
            >
              <Trophy className="h-4 w-4 text-[#FBBF24]" />
              <span>Rankings</span>
            </button>
            <button
              onClick={() => onOpenGameSetup('mudo', 'instant')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#131A2B]/85 px-4 py-3 text-sm font-semibold text-white border border-[#1E293B] backdrop-blur-md transition hover:border-slate-600 whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current text-[#FF5C8D]" />
              <span>Quick Play</span>
            </button>
          </div>
        </div>
      </section>

      {/* Live & Playable Now */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Live &amp; Playable Now</h2>
            <p className="text-sm text-slate-400">
              Casual ({STAKE_TIERS.casual.entryFee.mudo} CYC) · Standard ({STAKE_TIERS.standard.entryFee.mudo} CYC) · High Roller ({STAKE_TIERS['high-roller'].entryFee.mudo} CYC)
            </p>
          </div>
          <span className="text-xs font-medium text-slate-400">
            {LIVE_GAMES.length} Live Rooms · Voice &amp; Music Ready
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {LIVE_GAMES.map((game) => (
            <article
              key={game.id}
              className={`group flex flex-col overflow-hidden rounded-2xl glass-card transition duration-200 hover:-translate-y-1 ${game.accentRing}`}
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0B0F1A]">
                <SafeImage
                  src={game.image}
                  alt={`${game.title} 4-player game showcase`}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  fallbackGradient={game.fallbackGradient}
                  fallbackLabel={game.title}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0B0F1A] via-[#0B0F1A]/40 to-transparent" />
                <div className="absolute top-3 left-3 flex items-center gap-1.5 rounded-lg bg-[#0B0F1A]/80 px-2.5 py-1 text-[11px] font-semibold text-white border border-[#1E293B] backdrop-blur-md">
                  <Users className="h-3 w-3 text-[#FBBF24]" />
                  <span>{game.maxPlayers}-Player Room</span>
                </div>
                <div className="absolute top-3 right-3 flex items-center gap-1.5 rounded-lg bg-[#0B0F1A]/80 px-2 py-1 border border-[#1E293B] backdrop-blur-md">
                  {game.hasLiveCall && (
                    <PhoneCall className="h-3 w-3 text-[#14B8A6]" aria-label="Live Call supported" />
                  )}
                  {game.hasSyncedMusic && (
                    <Music2 className="h-3 w-3 text-[#FF5C8D]" aria-label="Synced Music supported" />
                  )}
                </div>
              </div>

              <div className="flex flex-1 flex-col gap-3 p-5">
                <div>
                  <div className={`text-[11px] font-medium ${game.accentText}`}>{game.meta}</div>
                  <h3 className="mt-1 font-display text-xl font-bold text-white">{game.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{game.subtitle}</p>
                </div>

                <div className="mt-auto flex flex-col gap-2 pt-3">
                  <button
                    onClick={() => game.playableId && onOpenGameSetup(game.playableId, 'instant')}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#FBBF24] px-4 py-2.5 text-sm font-bold text-[#0B0F1A] transition hover:bg-[#FCD34D] whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Play vs Bots</span>
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => game.playableId && onOpenGameSetup(game.playableId, 'private-host')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#131A2B] border border-[#1E293B] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-[#6366F1]/60 hover:text-white whitespace-nowrap"
                    >
                      <Users className="h-3.5 w-3.5 text-[#818CF8]" />
                      <span>Create Room</span>
                    </button>
                    <button
                      onClick={() => game.playableId && onOpenGameSetup(game.playableId, 'private-join')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#131A2B] border border-[#1E293B] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-[#14B8A6]/60 hover:text-white whitespace-nowrap"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[#14B8A6]" />
                      <span>Join Code</span>
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Coming Soon — Scalable Platform Roadmap */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Coming Soon</h2>
            <p className="text-sm text-slate-400">
              More 4-player classics built for your ChaarYaar voice &amp; music rooms.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500">
            {COMING_SOON_GAMES.length} Titles in Pipeline
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {COMING_SOON_GAMES.map((game) => {
            const notified = notifiedIds.includes(game.id);
            return (
              <article
                key={game.id}
                className="flex flex-col overflow-hidden rounded-2xl glass-card opacity-90 transition hover:opacity-100"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0B0F1A]">
                  <SafeImage
                    src={game.image}
                    alt={`${game.title} coming soon preview`}
                    className="h-full w-full object-cover brightness-[0.65] saturate-[0.8]"
                    fallbackGradient={game.fallbackGradient}
                    fallbackLabel={game.title}
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0F1A] via-[#0B0F1A]/35 to-transparent" />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5 rounded-lg bg-[#0B0F1A]/85 px-2.5 py-1 text-[11px] font-semibold text-slate-200 border border-[#1E293B] backdrop-blur-md">
                    <Lock className="h-3 w-3 text-[#FF5C8D]" />
                    <span>{game.etaLabel ?? 'Coming Soon'}</span>
                  </div>
                  <div className="absolute top-3 right-3 flex items-center gap-1.5 rounded-lg bg-[#0B0F1A]/85 px-2 py-1 border border-[#1E293B] backdrop-blur-md">
                    <PhoneCall className="h-3 w-3 text-[#14B8A6]/80" aria-hidden="true" />
                    <Music2 className="h-3 w-3 text-[#FF5C8D]/80" aria-hidden="true" />
                  </div>
                </div>

                <div className="flex flex-1 flex-col gap-3 p-5">
                  <div>
                    <div className={`text-[11px] font-medium ${game.accentText}`}>{game.meta}</div>
                    <h3 className="mt-1 font-display text-xl font-bold text-white">{game.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{game.subtitle}</p>
                  </div>

                  <div className="mt-auto pt-3">
                    <button
                      onClick={() => toggleNotify(game.id, game.title)}
                      className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition whitespace-nowrap ${
                        notified
                          ? 'bg-[#14B8A6]/15 border-[#14B8A6]/50 text-[#2DD4BF]'
                          : 'bg-[#131A2B] border-[#1E293B] text-slate-200 hover:border-[#FBBF24]/50 hover:text-white'
                      }`}
                    >
                      {notified ? (
                        <BellRing className="h-3.5 w-3.5" />
                      ) : (
                        <Bell className="h-3.5 w-3.5" />
                      )}
                      <span>{notified ? 'Alert Enabled' : 'Notify Me'}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Bottom Banner Ad Slot */}
      <section className="pt-1">
        <BannerAdSlot onWatchRewarded={onOpenRewardedAd} />
      </section>

      {/* Clean Branded Footer */}
      <footer className="flex flex-col items-center justify-between gap-3 border-t border-[#1E293B] pt-6 pb-4 text-center sm:flex-row sm:text-left">
        <div className="flex flex-col items-center gap-1 sm:items-start">
          <Logo variant="full" size="sm" />
          <p className="text-xs text-slate-500">
            4 Friends. 1 Room. Endless Vibes. · Play. Call. Vibe.
          </p>
        </div>
        <p className="text-xs text-slate-500">
          ChaarYaar Coins (CYC) are virtual entertainment coins only.
        </p>
      </footer>
    </main>
  );
}
