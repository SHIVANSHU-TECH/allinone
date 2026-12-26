import { useEffect, useState } from 'react';
import { AlertTriangle, Bot, Loader2, Play, Users, Wifi, X } from 'lucide-react';
import { STAKE_TIERS, type GameId, type RoomMode, type StakeTierId } from '../../types/game';
import { generateRoomCode } from '../../services/storageService';
import {
  createOnlineRoom,
  joinOnlineRoomByCode,
  type OnlineRoomRecord,
} from '../../services/roomService';
import { soundEngine } from '../../services/soundService';
import { CycCoinIcon } from '../ui/CycCoinIcon';

interface RoomSetupModalProps {
  open: boolean;
  gameId: GameId;
  initialMode: RoomMode;
  playerCoins: number;
  username: string;
  avatarId: string;
  onClose: () => void;
  onLaunchOffline: (params: {
    gameId: GameId;
    mode: RoomMode;
    stakeTier: StakeTierId;
    roomCode: string;
  }) => void;
  onEnterOnlineRoom: (room: OnlineRoomRecord, uid: string, newBalance: number | null) => void;
  onOfferAd: () => void;
}

const GAME_NAMES: Record<GameId, string> = {
  mudo: 'Mudo King',
  onu: 'ONU',
  'meri-patti': 'Meri Patti',
};

export function RoomSetupModal({
  open,
  gameId,
  initialMode,
  playerCoins,
  username,
  avatarId,
  onClose,
  onLaunchOffline,
  onEnterOnlineRoom,
  onOfferAd,
}: RoomSetupModalProps) {
  const [mode, setMode] = useState<RoomMode>(initialMode);
  const [stakeTier, setStakeTier] = useState<StakeTierId>('casual');
  const [maxPlayers, setMaxPlayers] = useState<number>(4);
  const [joinCode, setJoinCode] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setMaxPlayers(4);
      setError(null);
      setSubmitting(false);
    }
  }, [open, initialMode, gameId]);

  if (!open) return null;

  const selectedTier = STAKE_TIERS[stakeTier];
  const requiredCoins = selectedTier.entryFee[gameId];
  const hasEnoughCoins = playerCoins >= requiredCoins;

  const handleFallbackBots = () => {
    setError(null);
    onLaunchOffline({
      gameId,
      mode: 'instant',
      stakeTier,
      roomCode: generateRoomCode(),
    });
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setError(null);

    if (mode === 'instant') {
      if (!hasEnoughCoins) {
        onOfferAd();
        return;
      }
      onLaunchOffline({
        gameId,
        mode: 'instant',
        stakeTier,
        roomCode: generateRoomCode(),
      });
      return;
    }

    if (mode === 'private-host') {
      if (!hasEnoughCoins) {
        onOfferAd();
        return;
      }
      setSubmitting(true);
      try {
        const res = await createOnlineRoom({
          gameId,
          stakeTier,
          entryFee: requiredCoins,
          maxPlayers: gameId === 'mudo' ? 4 : maxPlayers,
          username,
          avatarId,
          fallbackCoins: playerCoins,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        soundEngine.sfxClick();
        onEnterOnlineRoom(res.room, res.uid, res.newBalance);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // private-join
    const cleaned = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length < 4) {
      setError('Enter a valid ChaarYaar room code (e.g. CY-4092).');
      return;
    }
    setSubmitting(true);
    try {
      const res = await joinOnlineRoomByCode({
        roomCode: cleaned,
        username,
        avatarId,
        fallbackCoins: playerCoins,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      soundEngine.sfxClick();
      onEnterOnlineRoom(res.room, res.uid, res.newBalance);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl glass-card shadow-2xl animate-pop-in overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">{GAME_NAMES[gameId]}</h2>
            <p className="text-xs text-slate-400">Play offline vs bots or host a live room</p>
          </div>
          <button
            onClick={onClose}
            disabled={submitting}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-40"
            aria-label="Close setup modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-4 p-5">
          {/* Room Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/35 p-1">
            {(
              [
                { id: 'instant' as RoomMode, label: 'Vs Bots' },
                { id: 'private-host' as RoomMode, label: 'Create' },
                { id: 'private-join' as RoomMode, label: 'Join Code' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  setMode(opt.id);
                  setError(null);
                }}
                disabled={submitting}
                className={`rounded-lg py-2 text-xs font-semibold transition whitespace-nowrap ${
                  mode === opt.id ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Stake Tier Selector (shown for instant and create) */}
          {mode !== 'private-join' && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-slate-300">Select Table Stakes</span>
              <div className="flex flex-col gap-2">
                {(['casual', 'standard', 'high-roller'] as StakeTierId[]).map((id) => {
                  const tier = STAKE_TIERS[id];
                  const fee = tier.entryFee[gameId];
                  const active = stakeTier === id;
                  const affordable = playerCoins >= fee;
                  return (
                    <button
                      key={id}
                      onClick={() => setStakeTier(id)}
                      disabled={submitting}
                      className={`flex items-center justify-between rounded-xl px-3.5 py-3 text-left ring-1 transition ${
                        active
                          ? 'bg-amber-500/15 ring-amber-400/70'
                          : 'bg-white/[0.03] ring-white/10 hover:bg-white/[0.07]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2 text-sm font-bold text-white">
                          <span>{tier.label}</span>
                          {!affordable && (
                            <span className="text-[11px] font-medium text-rose-300">· Low coins</span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400">{tier.description}</div>
                      </div>
                      <div className="flex flex-col items-end font-mono tabular-nums">
                        <span className="flex items-center gap-1 text-sm font-bold text-[#FBBF24]">
                          <CycCoinIcon className="h-3.5 w-3.5" />
                          {fee}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {gameId === 'meri-patti'
                            ? 'Boot'
                            : `Pool ${fee * (mode === 'private-host' && gameId !== 'mudo' ? maxPlayers : 4)}`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Max Players Selector (online host mode) */}
          {mode === 'private-host' && gameId !== 'mudo' && (
            <div className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3.5 py-2.5 ring-1 ring-white/10">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                <Users className="h-4 w-4 text-violet-300" />
                <span>Table Size</span>
              </div>
              <div className="flex items-center gap-1.5">
                {[2, 3, 4].map((count) => (
                  <button
                    key={count}
                    onClick={() => setMaxPlayers(count)}
                    disabled={submitting}
                    className={`rounded-lg px-3 py-1 font-mono text-xs font-bold transition ${
                      maxPlayers === count
                        ? 'bg-violet-500 text-white'
                        : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {count}P
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Join Code Input */}
          {mode === 'private-join' && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="room-code-input" className="text-xs font-semibold text-slate-300">
                Enter ChaarYaar Room Code
              </label>
              <input
                id="room-code-input"
                type="text"
                maxLength={7}
                placeholder="CY-4092"
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(e.target.value.toUpperCase());
                  setError(null);
                }}
                disabled={submitting}
                className="w-full rounded-xl bg-[#0B0F1A] px-4 py-3 text-center font-mono text-lg font-bold tracking-[0.22em] text-white placeholder-slate-600 border border-[#1E293B] focus:outline-none focus:border-[#FBBF24]"
              />
              <p className="text-[11px] text-slate-400">
                Entry fee is deducted atomically in ChaarYaar Coins (CYC) when joining.
              </p>
            </div>
          )}

          {/* Info helper */}
          {mode === 'private-host' && (
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <Wifi className="h-3.5 w-3.5 text-[#14B8A6] shrink-0" />
              <span>
                Generates a live CY- room code. Empty seats can be filled with bots in the lobby.
              </span>
            </div>
          )}

          {/* Inline Error + Instant Bot Fallback */}
          {error && (
            <div className="flex flex-col gap-2 rounded-xl bg-rose-500/12 p-3 ring-1 ring-rose-400/35">
              <div className="flex items-start gap-2 text-xs text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300 mt-0.5" />
                <span>{error}</span>
              </div>
              <button
                onClick={handleFallbackBots}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-white/10 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <Bot className="h-3.5 w-3.5 text-amber-300" />
                <span>Play vs Bots Instead (Offline)</span>
              </button>
            </div>
          )}

          <button
            onClick={() => void handleSubmit()}
            disabled={submitting}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition disabled:opacity-60 ${
              mode !== 'private-join' && !hasEnoughCoins
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/25 hover:bg-amber-400'
            }`}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
            <span>
              {submitting
                ? mode === 'private-join'
                  ? 'Joining Room...'
                  : 'Creating Room...'
                : mode !== 'private-join' && !hasEnoughCoins
                ? 'Watch Ad for +200 CYC'
                : mode === 'private-join'
                ? 'Join Online Room'
                : mode === 'private-host'
                ? `Create Online Room (${requiredCoins} CYC)`
                : `Play vs Bots (${requiredCoins} CYC)`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
