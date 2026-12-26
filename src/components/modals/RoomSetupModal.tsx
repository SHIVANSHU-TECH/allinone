import { useEffect, useState } from 'react';
import { Check, Coins, Copy, Play, Users, X } from 'lucide-react';
import { STAKE_TIERS, type GameId, type RoomMode, type StakeTierId } from '../../types/game';
import { generateRoomCode } from '../../services/storageService';
import { soundEngine } from '../../services/soundService';

interface RoomSetupModalProps {
  open: boolean;
  gameId: GameId;
  initialMode: RoomMode;
  playerCoins: number;
  onClose: () => void;
  onLaunch: (params: { gameId: GameId; mode: RoomMode; stakeTier: StakeTierId; roomCode: string }) => void;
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
  onClose,
  onLaunch,
  onOfferAd,
}: RoomSetupModalProps) {
  const [mode, setMode] = useState<RoomMode>(initialMode);
  const [stakeTier, setStakeTier] = useState<StakeTierId>('casual');
  const [generatedCode, setGeneratedCode] = useState<string>(() => generateRoomCode());
  const [joinCode, setJoinCode] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(null);
      setCopied(false);
      if (initialMode === 'private-host') {
        setGeneratedCode(generateRoomCode());
      }
    }
  }, [open, initialMode, gameId]);

  if (!open) return null;

  const selectedTier = STAKE_TIERS[stakeTier];
  const requiredCoins = selectedTier.entryFee[gameId];
  const hasEnoughCoins = playerCoins >= requiredCoins;

  const handleCopy = () => {
    navigator.clipboard?.writeText(generatedCode).catch(() => {});
    setCopied(true);
    soundEngine.sfxClick();
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSubmit = () => {
    setError(null);
    if (!hasEnoughCoins) {
      onOfferAd();
      return;
    }
    if (mode === 'private-join') {
      const cleaned = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (cleaned.length < 4) {
        setError('Enter a valid 4–6 character room code.');
        return;
      }
      onLaunch({ gameId, mode, stakeTier, roomCode: cleaned.slice(0, 6) });
      return;
    }
    onLaunch({
      gameId,
      mode,
      stakeTier,
      roomCode: mode === 'private-host' ? generatedCode : generateRoomCode(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl glass-card shadow-2xl animate-pop-in overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">{GAME_NAMES[gameId]}</h2>
            <p className="text-xs text-slate-400">Choose stakes and room mode</p>
          </div>
          <button
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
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
                className={`rounded-lg py-2 text-xs font-semibold transition whitespace-nowrap ${
                  mode === opt.id ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Stake Tier Selector */}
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
                    className={`flex items-center justify-between rounded-xl px-3.5 py-3 text-left ring-1 transition ${
                      active
                        ? 'bg-amber-500/15 ring-amber-400/70'
                        : 'bg-white/[0.03] ring-white/10 hover:bg-white/[0.07]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold text-white">
                        <span>{tier.label}</span>
                        {!affordable && <span className="text-[11px] font-medium text-rose-300">· Low coins</span>}
                      </div>
                      <div className="text-xs text-slate-400">{tier.description}</div>
                    </div>
                    <div className="flex flex-col items-end font-mono tabular-nums">
                      <span className="flex items-center gap-1 text-sm font-bold text-amber-300">
                        <Coins className="h-3.5 w-3.5" />
                        {fee}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {gameId === 'meri-patti' ? 'Boot' : `Pool ${fee * 4}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Private Host Code Box */}
          {mode === 'private-host' && (
            <div className="flex items-center justify-between rounded-xl bg-violet-500/10 px-4 py-3 ring-1 ring-violet-400/30">
              <div>
                <div className="text-[11px] text-violet-200/80">Your Private Room Code</div>
                <div className="font-mono text-lg font-bold tracking-[0.2em] text-white">{generatedCode}</div>
              </div>
              <button
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-500/25 px-3 py-1.5 text-xs font-semibold text-violet-100 hover:bg-violet-500/40"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}

          {/* Join Code Input */}
          {mode === 'private-join' && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="room-code-input" className="text-xs font-semibold text-slate-300">
                Enter Room Code
              </label>
              <input
                id="room-code-input"
                type="text"
                maxLength={6}
                placeholder="e.g. X7K9M2"
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(e.target.value.toUpperCase());
                  setError(null);
                }}
                className="w-full rounded-xl bg-slate-950 px-4 py-2.5 text-center font-mono text-lg font-bold tracking-[0.25em] text-white placeholder-slate-600 ring-1 ring-white/15 focus:outline-none focus:ring-amber-400"
              />
              {error && <p className="text-xs text-rose-300">{error}</p>}
            </div>
          )}

          {mode !== 'instant' && (
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <Users className="h-3.5 w-3.5 text-violet-300 shrink-0" />
              <span>Empty seats fill automatically with smart AI bots so you start immediately.</span>
            </div>
          )}

          <button
            onClick={handleSubmit}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition ${
              hasEnoughCoins
                ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/25 hover:bg-amber-400'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            }`}
          >
            <Play className="h-4 w-4 fill-current" />
            <span>
              {!hasEnoughCoins
                ? `Watch Ad for +200 Coins`
                : mode === 'private-join'
                ? 'Join Table'
                : mode === 'private-host'
                ? 'Open Private Room'
                : `Start Match (${requiredCoins} Coins)`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
