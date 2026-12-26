import { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  LogOut,
  Play,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { STAKE_TIERS } from '../../types/game';
import { fromRtdbGameType, type OnlineRoomRecord } from '../../services/roomService';
import { AvatarView } from '../ui/AvatarView';
import { CycCoinIcon } from '../ui/CycCoinIcon';
import { Logo } from '../ui/Logo';
import { soundEngine } from '../../services/soundService';

const GAME_NAMES = {
  mudo: 'Mudo King',
  onu: 'ONU',
  meripatti: 'Meri Patti',
} as const;

interface MultiplayerWaitingRoomProps {
  room: OnlineRoomRecord;
  localUid: string;
  onToggleReady: () => void;
  onFillBots: () => Promise<void>;
  onStartMatch: () => Promise<void>;
  onLeave: () => void;
  onToast: (msg: string) => void;
}

export function MultiplayerWaitingRoom({
  room,
  localUid,
  onToggleReady,
  onFillBots,
  onStartMatch,
  onLeave,
  onToast,
}: MultiplayerWaitingRoomProps) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<'bots' | 'start' | null>(null);

  const isHost = room.hostUid === localUid;
  const players = Object.values(room.players || {}).sort((a, b) => a.seatIndex - b.seatIndex);
  const localPlayer = players.find((p) => p.uid === localUid);
  const emptySeats = Math.max(0, room.maxPlayers - players.length);
  const realPlayers = players.filter((p) => !p.isBot);
  const allReady = players.every((p) => p.isBot || p.uid === room.hostUid || p.ready);
  const canStart =
    isHost &&
    players.length >= (room.gameType === 'mudo' ? 4 : 2) &&
    allReady;

  const stake = STAKE_TIERS[room.stakeTier];
  const gameId = fromRtdbGameType(room.gameType);

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(room.roomCode).catch(() => {});
    setCopied(true);
    soundEngine.sfxClick();
    onToast(`Room code ${room.roomCode} copied!`);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleFillBots = async () => {
    setBusy('bots');
    try {
      await onFillBots();
      soundEngine.sfxClick();
      onToast('Empty seats filled with bots.');
    } finally {
      setBusy(null);
    }
  };

  const handleStart = async () => {
    if (room.gameType === 'mudo' && emptySeats > 0) {
      await handleFillBots();
    }
    setBusy('start');
    try {
      await onStartMatch();
      soundEngine.sfxWin();
    } finally {
      setBusy(null);
    }
  };

  const seats = Array.from({ length: room.maxPlayers }, (_, seatIdx) =>
    players.find((p) => p.seatIndex === seatIdx) ?? null
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090b12]/90 p-4 backdrop-blur-md">
      <div className="w-full max-w-lg rounded-2xl glass-card shadow-2xl animate-pop-in overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Logo variant="iconOnly" size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-white truncate">
                  {GAME_NAMES[room.gameType]} Room
                </h2>
                <span className="inline-flex items-center gap-1 rounded-md bg-[#14B8A6]/15 px-2 py-0.5 text-[10px] font-semibold text-[#2DD4BF] ring-1 ring-[#14B8A6]/35 whitespace-nowrap shrink-0">
                  <Wifi className="h-3 w-3" />
                  Live
                </span>
              </div>
              <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                <span>{stake.label}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#FBBF24]">
                  <CycCoinIcon className="h-3 w-3" />
                  {room.entryFee} CYC {gameId === 'meri-patti' ? 'boot' : 'entry'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Users className="h-3 w-3" />
                  {players.length}/{room.maxPlayers}
                </span>
              </p>
            </div>
          </div>

          <button
            onClick={onLeave}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-rose-500/20 hover:text-rose-200 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Leave</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col gap-4 p-5">
          {/* Room Code Banner */}
          <div className="flex items-center justify-between rounded-xl bg-violet-500/12 px-4 py-3 ring-1 ring-violet-400/35">
            <div>
              <div className="text-[11px] font-medium text-violet-200/80">
                Share Code with Friends
              </div>
              <div className="font-mono text-2xl font-extrabold tracking-[0.22em] text-white tabular-nums">
                {room.roomCode}
              </div>
            </div>
            <button
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-500/30 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-violet-500/45 whitespace-nowrap shrink-0"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          {/* Seat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {seats.map((player, seatIdx) => {
              if (!player) {
                return (
                  <div
                    key={`empty-${seatIdx}`}
                    className="flex items-center gap-3 rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-3"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-slate-500 shrink-0">
                      <Users className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-400">
                        Seat {seatIdx + 1} Open
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Waiting for player...
                      </div>
                    </div>
                  </div>
                );
              }

              const seatIsHost = player.uid === room.hostUid;
              const isMe = player.uid === localUid;
              const readyFlag = player.isBot || seatIsHost || player.ready;

              return (
                <div
                  key={player.uid}
                  className={`flex items-center justify-between gap-2.5 rounded-xl p-3 ring-1 transition ${
                    isMe
                      ? 'bg-amber-500/10 ring-amber-400/50'
                      : 'bg-white/[0.04] ring-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarView avatarId={player.avatarId} name={player.username} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-white">
                          {player.username}
                          {isMe ? ' (You)' : ''}
                        </span>
                        {seatIsHost && (
                          <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-label="Host" />
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px]">
                        {player.isBot ? (
                          <span className="inline-flex items-center gap-0.5 text-violet-300 font-medium">
                            <Bot className="h-3 w-3" />
                            AI Bot
                          </span>
                        ) : player.online ? (
                          <span className="inline-flex items-center gap-0.5 text-emerald-300 font-medium">
                            <Wifi className="h-3 w-3" />
                            Online
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-rose-300 font-medium">
                            <WifiOff className="h-3 w-3" />
                            Reconnecting
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`rounded-md px-2 py-1 text-[10px] font-bold whitespace-nowrap shrink-0 ${
                      readyFlag
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {seatIsHost ? 'Host' : readyFlag ? 'Ready' : 'Waiting'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Info helper */}
          <p className="text-[11px] text-slate-400 text-center">
            {isHost
              ? room.gameType === 'mudo' && emptySeats > 0
                ? 'Mudo King needs 4 seats — click Fill Empty Seats with Bots before starting.'
                : emptySeats > 0
                ? `${realPlayers.length} live player${realPlayers.length === 1 ? '' : 's'} joined. Fill empty seats with bots anytime or wait for friends.`
                : allReady
                ? 'All players are ready — start the match!'
                : 'Waiting for all joined players to toggle Ready.'
              : localPlayer?.ready
              ? 'You are ready! Waiting for the host to start the match.'
              : 'Tap Ready when you are set to play.'}
          </p>

          {/* Actions */}
          <div className="flex flex-col gap-2">
            {isHost ? (
              <div className="flex flex-col sm:flex-row gap-2">
                {emptySeats > 0 && (
                  <button
                    onClick={() => void handleFillBots()}
                    disabled={busy !== null}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-500/25 px-4 py-3 text-xs font-bold text-violet-100 ring-1 ring-violet-400/40 transition hover:bg-violet-500/35 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Bot className="h-4 w-4" />
                    <span>
                      {busy === 'bots'
                        ? 'Filling Seats...'
                        : `Fill ${emptySeats} Empty Seat${emptySeats === 1 ? '' : 's'} with Bots`}
                    </span>
                  </button>
                )}

                <button
                  onClick={() => void handleStart()}
                  disabled={busy !== null || (!canStart && !(room.gameType === 'mudo' && allReady))}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/25 transition hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{busy === 'start' ? 'Starting...' : 'Start Match'}</span>
                </button>
              </div>
            ) : (
              <button
                onClick={onToggleReady}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition ${
                  localPlayer?.ready
                    ? 'bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/15'
                    : 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400'
                }`}
              >
                <Check className="h-4 w-4" />
                <span>{localPlayer?.ready ? 'Cancel Ready' : 'I am Ready'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
