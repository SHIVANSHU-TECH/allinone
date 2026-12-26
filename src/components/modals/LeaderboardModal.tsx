import { useCallback, useEffect, useState } from 'react';
import {
  Coins,
  Crown,
  LogIn,
  LogOut,
  RefreshCw,
  Trophy,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  LeaderboardEntry,
  LeaderboardGameFilter,
  LeaderboardMetric,
  LeaderboardPeriod,
  UserProfile,
} from '../../types/game';
import {
  fetchGlobalLeaderboard,
  getEntryDisplayScore,
  syncPlayerLeaderboard,
} from '../../services/leaderboardService';
import { signInWithGoogle, signOutFirebase } from '../../services/firebase';
import { AvatarView } from '../ui/AvatarView';

interface LeaderboardModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  authUser: User | null;
  onToast: (msg: string) => void;
}

const PERIOD_OPTIONS: Array<{ id: LeaderboardPeriod; label: string }> = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'all-time', label: 'All-Time' },
];

const GAME_FILTER_OPTIONS: Array<{ id: LeaderboardGameFilter; label: string }> = [
  { id: 'all', label: 'All Games' },
  { id: 'mudo', label: 'Mudo King' },
  { id: 'onu', label: 'ONU' },
  { id: 'meri-patti', label: 'Meri Patti' },
];

export function LeaderboardModal({
  open,
  onClose,
  profile,
  authUser,
  onToast,
}: LeaderboardModalProps) {
  const [period, setPeriod] = useState<LeaderboardPeriod>('all-time');
  const [metric, setMetric] = useState<LeaderboardMetric>('coins');
  const [gameFilter, setGameFilter] = useState<LeaderboardGameFilter>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadRankings = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const rows = await fetchGlobalLeaderboard(period, metric, gameFilter);
      setEntries(rows);
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Unable to load leaderboard.';
      if (text.toLowerCase().includes('quota')) {
        setErrorMsg('Daily Firestore quota reached. Rankings will refresh after midnight Pacific.');
      } else {
        setErrorMsg('Could not load global rankings right now. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }, [period, metric, gameFilter]);

  useEffect(() => {
    if (open) {
      void loadRankings();
    }
  }, [open, loadRankings]);

  if (!open) return null;

  const handleSignIn = async () => {
    setSyncing(true);
    try {
      const cred = await signInWithGoogle();
      if (cred.user) {
        await syncPlayerLeaderboard(profile);
        onToast('Signed in and synced your global rank!');
        await loadRankings();
      }
    } catch {
      onToast('Google sign-in was cancelled or blocked.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSyncNow = async () => {
    if (!authUser) return;
    setSyncing(true);
    try {
      await syncPlayerLeaderboard(profile);
      onToast('Rank synced to Global Leaderboard.');
      await loadRankings();
    } catch {
      onToast('Could not sync rank right now.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutFirebase();
      onToast('Signed out of leaderboard sync.');
    } catch {
      // ignore
    }
  };

  const myIndex = authUser ? entries.findIndex((e) => e.uid === authUser.uid) : -1;

  const formatScoreLabel = (val: number): string => {
    if (metric === 'coins') {
      if (period === 'all-time') return `${val.toLocaleString()} coins`;
      return `${val >= 0 ? '+' : ''}${val.toLocaleString()} coins`;
    }
    return `${val} ${val === 1 ? 'win' : 'wins'}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl glass-card shadow-2xl animate-pop-in">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <Trophy className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-white leading-tight truncate">
                Global Leaderboard
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Live rankings across Mudo King, ONU &amp; Meri Patti
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => void loadRankings()}
              disabled={loading}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-slate-300 transition hover:bg-white/15 hover:text-white disabled:opacity-50"
              aria-label="Refresh leaderboard"
              title="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-slate-400 transition hover:bg-white/15 hover:text-white"
              aria-label="Close leaderboard"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Auth & Sync Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/25 px-5 py-2.5 text-xs">
          {authUser ? (
            <>
              <div className="flex items-center gap-2 min-w-0 text-slate-300">
                <span className="truncate">
                  Synced as <strong className="text-white">{profile.username}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-amber-300 tabular-nums shrink-0">
                  {myIndex >= 0 ? `Rank #${myIndex + 1}` : 'Ready to post'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => void handleSyncNow()}
                  disabled={syncing}
                  className="rounded-lg bg-emerald-500/20 px-2.5 py-1 font-semibold text-emerald-300 transition hover:bg-emerald-500/30 disabled:opacity-50 whitespace-nowrap"
                >
                  {syncing ? 'Syncing...' : 'Sync Score'}
                </button>
                <button
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 font-medium text-slate-400 transition hover:bg-white/10 hover:text-white whitespace-nowrap"
                >
                  <LogOut className="h-3 w-3" />
                  <span>Sign Out</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="text-slate-400">
                Sign in with Google to publish your coins &amp; wins globally.
              </span>
              <button
                onClick={() => void handleSignIn()}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{syncing ? 'Signing in...' : 'Post My Rank'}</span>
              </button>
            </>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-col gap-2.5 border-b border-white/10 px-5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Period Tabs */}
            <div className="flex items-center gap-1 rounded-xl bg-black/35 p-1">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setPeriod(opt.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                    period === opt.id ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Metric Switch */}
            <div className="flex items-center gap-1 rounded-xl bg-black/35 p-1">
              <button
                onClick={() => setMetric('coins')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                  metric === 'coins' ? 'bg-white/15 text-amber-300' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Coins className="h-3.5 w-3.5" />
                <span>Coins</span>
              </button>
              <button
                onClick={() => setMetric('wins')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                  metric === 'wins' ? 'bg-white/15 text-emerald-300' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Trophy className="h-3.5 w-3.5" />
                <span>Victories</span>
              </button>
            </div>
          </div>

          {/* Per-game filter (meaningful for All-Time victories) */}
          {metric === 'wins' && period === 'all-time' && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {GAME_FILTER_OPTIONS.map((g) => (
                <button
                  key={g.id}
                  onClick={() => setGameFilter(g.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition whitespace-nowrap shrink-0 ${
                    gameFilter === g.id
                      ? 'bg-violet-500/25 text-violet-200 ring-1 ring-violet-400/40'
                      : 'bg-white/[0.04] text-slate-400 hover:text-white'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Rankings List */}
        <div className="flex-1 overflow-y-auto px-5 py-3">
          {errorMsg && (
            <div className="mb-3 rounded-xl bg-rose-500/15 px-4 py-3 text-xs text-rose-200 ring-1 ring-rose-400/30">
              {errorMsg}
            </div>
          )}

          {loading ? (
            <div className="flex flex-col gap-2 py-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-14 w-full animate-pulse rounded-xl bg-white/[0.05]" />
              ))}
            </div>
          ) : entries.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
              <Crown className="h-10 w-10 text-amber-400/40" />
              <p className="font-display text-base font-bold text-white">No entries for this period yet</p>
              <p className="max-w-xs text-xs text-slate-400">
                {period === 'all-time'
                  ? 'Be the first player to post your coins and match victories to the global board.'
                  : 'Play a match today or sync your score to claim the #1 spot!'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {entries.map((entry, idx) => {
                const rank = idx + 1;
                const isMe = authUser?.uid === entry.uid;
                const scoreVal = getEntryDisplayScore(entry, period, metric, gameFilter);
                return (
                  <div
                    key={entry.uid}
                    className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 transition ${
                      isMe
                        ? 'bg-amber-500/15 ring-1 ring-amber-400/50'
                        : rank <= 3
                        ? 'bg-white/[0.06] ring-1 ring-white/10'
                        : 'bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold tabular-nums ${
                          rank === 1
                            ? 'bg-amber-400 text-slate-950'
                            : rank === 2
                            ? 'bg-slate-300 text-slate-950'
                            : rank === 3
                            ? 'bg-amber-700 text-amber-100'
                            : 'bg-white/5 text-slate-400'
                        }`}
                      >
                        {rank}
                      </div>
                      <AvatarView avatarId={entry.avatarId} name={entry.username} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-white truncate">
                          <span className="truncate">{entry.username}</span>
                          {isMe && <span className="text-[11px] font-medium text-amber-300">(You)</span>}
                          {rank === 1 && <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono tabular-nums">
                          <span>Mudo {entry.mudoWins}</span>
                          <span aria-hidden="true">·</span>
                          <span>ONU {entry.onuWins}</span>
                          <span aria-hidden="true">·</span>
                          <span>Patti {entry.meriPattiWins}</span>
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div
                        className={`text-sm font-bold ${
                          metric === 'coins' ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        {formatScoreLabel(scoreVal)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {entry.totalWins}/{entry.totalMatches} W/M
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Local Standing Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-black/30 px-5 py-3 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <AvatarView avatarId={profile.avatarId} name={profile.username} size="xs" />
            <span className="font-semibold text-white">{profile.username}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-amber-300 tabular-nums">
              {profile.coins.toLocaleString()} coins
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-emerald-300 tabular-nums">
              {profile.totalWins} wins
            </span>
          </div>
          <span className="font-mono text-[10px] text-slate-500">
            Today: {profile.dailyWins}W · Week: {profile.weeklyWins}W
          </span>
        </div>
      </div>
    </div>
  );
}
