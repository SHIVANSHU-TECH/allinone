import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Copy, Check, Dices, RotateCcw, Star, Trophy, Users } from 'lucide-react';
import { STAKE_TIERS, type ActiveRoomSession } from '../../../types/game';
import { soundEngine } from '../../../services/soundService';
import { subscribeGameState, writeGameState } from '../../../services/roomService';
import { AvatarView } from '../../ui/AvatarView';
import { CycCoinIcon } from '../../ui/CycCoinIcon';
import {
  COLOR_META,
  COLOR_ORDER,
  OUTER_TRACK,
  HOME_STRETCH,
  SAFE_INDICES,
  STAR_INDICES,
  START_INDEX,
  YARD_SLOTS,
  chooseBotMove,
  createInitialPlayers,
  getMovableTokenIds,
  getOuterIndex,
  getTokenCoord,
  hasPlayerWon,
  type MudoColor,
  type MudoPlayer,
} from './mudoEngine';

interface MudoSyncedState {
  players: MudoPlayer[];
  turnIndex: number;
  diceValue: number;
  phase: 'ROLL' | 'MOVE' | 'ANIMATING' | 'GAME_OVER';
  consecutiveSixes: number;
  banner: string;
  winnerColor: MudoColor | null;
  revision: number;
}

interface MudoKingGameProps {
  session: ActiveRoomSession;
  onExit: () => void;
  onFinishMatch: (result: { won: boolean; delta: number; summary: string }) => void;
  onOpenSocial: () => void;
  onChargeEntry: (amount: number) => boolean;
  onPayout: (amount: number) => void;
  socialOpen: boolean;
}

/**
 * Crisp 3D-style glossy beveled Dice component with recessed pips and live face-tumble cycling.
 */
function DiceFace({
  value,
  rolling,
  readyToRoll,
  accentHex,
  onClick,
  disabled,
}: {
  value: number;
  rolling: boolean;
  readyToRoll: boolean;
  accentHex: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const [displayValue, setDisplayValue] = useState<number>(value);

  useEffect(() => {
    if (!rolling) {
      setDisplayValue(value);
      return;
    }
    const id = window.setInterval(() => {
      setDisplayValue((prev) => {
        const next = Math.floor(Math.random() * 6) + 1;
        return next === prev ? (next % 6) + 1 : next;
      });
    }, 68);
    return () => window.clearInterval(id);
  }, [rolling, value]);

  const pips: Record<number, number[][]> = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[28, 28], [50, 50], [72, 72]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6: [[28, 23], [72, 23], [28, 50], [72, 50], [28, 77], [72, 77]],
  };

  const activeFace = pips[displayValue] ?? pips[6];
  const isSix = !rolling && value === 6;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={rolling ? 'Rolling dice' : `Dice showing ${value}. ${readyToRoll ? 'Tap to roll' : ''}`}
      className={`group relative h-20 w-20 rounded-[18px] p-[3px] transition-transform duration-150 focus:outline-none ${
        readyToRoll && !disabled ? 'cursor-pointer hover:scale-105 active:scale-95 animate-dice-ready' : 'cursor-default'
      } ${rolling ? 'animate-dice-tumble' : ''}`}
      style={{
        background: `linear-gradient(145deg, #ffffff 0%, #f1e3b8 55%, #caa34a 100%)`,
        boxShadow: readyToRoll
          ? undefined
          : '0 10px 22px rgba(0,0,0,0.48), inset 0 -3px 6px rgba(120,82,18,0.35)',
      }}
    >
      {/* Inner beveled glossy die face */}
      <div
        className="relative flex h-full w-full items-center justify-center rounded-[15px] overflow-hidden"
        style={{
          background:
            'radial-gradient(circle at 26% 22%, #ffffff 0%, #fdf8ec 52%, #eadcb9 100%)',
          boxShadow: 'inset 0 2px 4px rgba(255,255,255,0.95), inset 0 -4px 8px rgba(146,112,48,0.28)',
        }}
      >
        {/* Subtle specular corner sheen */}
        <span
          className="pointer-events-none absolute -top-2 -left-2 h-10 w-10 rounded-full opacity-55"
          style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.95), transparent 70%)' }}
        />

        <svg viewBox="0 0 100 100" className="relative h-[88%] w-[88%]">
          <defs>
            <radialGradient id="pip-dark" cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="55%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#020617" />
            </radialGradient>
            <radialGradient id="pip-accent" cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="55%" stopColor="#e11d48" />
              <stop offset="100%" stopColor="#881337" />
            </radialGradient>
          </defs>
          {activeFace.map(([x, y], i) => (
            <g key={i}>
              {/* Outer bevel recess ring */}
              <circle cx={x} cy={y + 1.2} r={displayValue === 1 ? 13 : 10.2} fill="rgba(255,255,255,0.8)" />
              <circle
                cx={x}
                cy={y}
                r={displayValue === 1 ? 12 : 9.4}
                fill={displayValue === 1 || isSix ? 'url(#pip-accent)' : 'url(#pip-dark)'}
              />
              {/* Tiny inner glossy glint */}
              <circle
                cx={x - (displayValue === 1 ? 3.5 : 2.6)}
                cy={y - (displayValue === 1 ? 3.5 : 2.6)}
                r={displayValue === 1 ? 2.4 : 1.7}
                fill="rgba(255,255,255,0.45)"
              />
            </g>
          ))}
        </svg>

        {/* Active player color dot indicator on rim */}
        <span
          className="pointer-events-none absolute bottom-1 right-1 h-2 w-2 rounded-full ring-1 ring-white/80"
          style={{ backgroundColor: accentHex }}
        />
      </div>
    </button>
  );
}

/**
 * Glossy SVG Pawn / Goti token piece with distinct silhouette, dark outline, specular gleam,
 * and drop shadow for crisp visibility on both white and colored board tiles.
 */
function GotiPawnSvg({ color, hex, darkHex }: { color: MudoColor; hex: string; darkHex: string }) {
  const gradId = `goti-grad-${color}`;
  const shineId = `goti-shine-${color}`;
  return (
    <svg
      viewBox="0 0 40 48"
      className="h-full w-full drop-shadow-[0_3px_3px_rgba(0,0,0,0.55)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="22%" stopColor={hex} />
          <stop offset="78%" stopColor={hex} />
          <stop offset="100%" stopColor={darkHex} />
        </linearGradient>
        <radialGradient id={shineId} cx="35%" cy="28%" r="60%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
          <stop offset="55%" stopColor="#ffffff" stopOpacity="0.15" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* Flared pawn pedestal base */}
      <path
        d="M8.5 42.5 C8.5 34, 14 27, 15.5 22 L24.5 22 C26 27, 31.5 34, 31.5 42.5 Z"
        fill={`url(#${gradId})`}
        stroke="#0b0f1a"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Base foot rim */}
      <ellipse
        cx="20"
        cy="42.5"
        rx="12.2"
        ry="3.6"
        fill={darkHex}
        stroke="#0b0f1a"
        strokeWidth="2"
      />
      {/* Neck collar ring */}
      <ellipse
        cx="20"
        cy="22"
        rx="7.5"
        ry="2.6"
        fill="#f8fafc"
        stroke="#0b0f1a"
        strokeWidth="1.8"
      />
      {/* Rounded pawn head */}
      <circle
        cx="20"
        cy="13"
        r="9.8"
        fill={`url(#${gradId})`}
        stroke="#0b0f1a"
        strokeWidth="2.4"
      />
      {/* Glossy white crown glint */}
      <circle cx="17" cy="9.8" r="5" fill={`url(#${shineId})`} />
      {/* Subtle white inner ring for crisp readability */}
      <circle cx="20" cy="13" r="4.2" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="1.4" />
    </svg>
  );
}

/**
 * Clean mini-grid offsets for 1, 2, 3, 4, and 5+ tokens sharing one square
 * so every goti stays visible and clickable with zero overlapping chaos.
 */
function getStackLayout(count: number, idx: number): { x: number; y: number; scale: number } {
  if (count <= 1) return { x: 0, y: -6, scale: 1 };
  if (count === 2) return { x: idx === 0 ? -24 : 24, y: -4, scale: 0.78 };
  if (count === 3) {
    if (idx === 0) return { x: -24, y: -18, scale: 0.7 };
    if (idx === 1) return { x: 24, y: -18, scale: 0.7 };
    return { x: 0, y: 18, scale: 0.7 };
  }
  if (count === 4) {
    return {
      x: idx % 2 === 0 ? -24 : 24,
      y: idx < 2 ? -22 : 18,
      scale: 0.64,
    };
  }
  // 5–8 tokens: tidy 3-column mini-grid
  const cols = 3;
  const row = Math.floor(idx / cols);
  const col = idx % cols;
  const rows = Math.ceil(count / cols);
  return {
    x: (col - 1) * 28,
    y: (row - (rows - 1) / 2) * 28,
    scale: 0.56,
  };
}

export function MudoKingGame({
  session,
  onExit,
  onFinishMatch,
  onOpenSocial,
  onChargeEntry,
  onPayout,
  socialOpen,
}: MudoKingGameProps) {
  const stake = STAKE_TIERS[session.stakeTier];
  const entryFee = stake.entryFee.mudo;
  const prizePool = entryFee * stake.prizeMultiplier;

  const isOnline = Boolean(session.isOnline && session.roomId);
  const isHost = !isOnline || session.hostUid === session.localUid;
  const localSeatIdx = Math.max(
    0,
    session.participants.findIndex((p) => (isOnline ? p.id === session.localUid : p.isHuman))
  );

  const [players, setPlayers] = useState<MudoPlayer[]>(() => createInitialPlayers(session.participants));
  const [turnIndex, setTurnIndex] = useState<number>(0);
  const [diceValue, setDiceValue] = useState<number>(6);
  const [rolling, setRolling] = useState<boolean>(false);
  const [phase, setPhase] = useState<'ROLL' | 'MOVE' | 'ANIMATING' | 'GAME_OVER'>('ROLL');
  const [movableIds, setMovableIds] = useState<number[]>([]);
  const [consecutiveSixes, setConsecutiveSixes] = useState<number>(0);
  const [banner, setBanner] = useState<string>('Match ready — tap the dice to roll!');
  const [winner, setWinner] = useState<MudoPlayer | null>(null);
  const [hoppingKey, setHoppingKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Refs for synchronous locks and fresh state inside async step timers (zero stale closures)
  const timersRef = useRef<number[]>([]);
  const botTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const chargedRef = useRef(false);
  const rollingRef = useRef(false);
  const movingRef = useRef(false);
  const phaseRef = useRef(phase);
  const turnIndexRef = useRef(turnIndex);
  const playersRef = useRef(players);
  const consecutiveSixesRef = useRef(consecutiveSixes);
  const revisionRef = useRef(0);
  const finishedNotifiedRef = useRef(false);

  useEffect(() => {
    phaseRef.current = phase;
    turnIndexRef.current = turnIndex;
    playersRef.current = players;
    consecutiveSixesRef.current = consecutiveSixes;
  }, [phase, turnIndex, players, consecutiveSixes]);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const pushOnlineState = useCallback(
    (snapshot: Omit<MudoSyncedState, 'revision'>) => {
      if (!isOnline || !session.roomId) return;
      revisionRef.current += 1;
      void writeGameState<MudoSyncedState>(session.roomId, {
        ...snapshot,
        revision: revisionRef.current,
      });
    },
    [isOnline, session.roomId]
  );

  useEffect(() => {
    mountedRef.current = true;
    if (!isOnline && !chargedRef.current) {
      chargedRef.current = true;
      onChargeEntry(entryFee);
    }
    return () => {
      mountedRef.current = false;
      clearAllTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Online Realtime Database state sync
  useEffect(() => {
    if (!isOnline || !session.roomId) return;
    if (isHost) {
      pushOnlineState({
        players: createInitialPlayers(session.participants),
        turnIndex: 0,
        diceValue: 6,
        phase: 'ROLL',
        consecutiveSixes: 0,
        banner: `${session.participants[0]?.name ?? 'Host'}'s turn to roll`,
        winnerColor: null,
      });
    }

    const unsub = subscribeGameState<MudoSyncedState>(session.roomId, (remote) => {
      if (!remote || !Array.isArray(remote.players)) return;
      if (remote.revision <= revisionRef.current) return;
      revisionRef.current = remote.revision;
      setPlayers(remote.players);
      playersRef.current = remote.players;
      setTurnIndex(remote.turnIndex);
      turnIndexRef.current = remote.turnIndex;
      setDiceValue(remote.diceValue);
      setPhase(remote.phase);
      phaseRef.current = remote.phase;
      setConsecutiveSixes(remote.consecutiveSixes);
      consecutiveSixesRef.current = remote.consecutiveSixes;
      setBanner(remote.banner);
      setRolling(false);
      rollingRef.current = false;

      if (remote.phase === 'MOVE' && remote.turnIndex === localSeatIdx) {
        const me = remote.players[localSeatIdx];
        if (me) {
          setMovableIds(getMovableTokenIds(me, remote.diceValue));
        }
      } else {
        setMovableIds([]);
      }

      if (remote.winnerColor) {
        const winPlayer = remote.players.find((p) => p.color === remote.winnerColor) ?? null;
        setWinner(winPlayer);
        if (winPlayer && !finishedNotifiedRef.current) {
          finishedNotifiedRef.current = true;
          const won = winPlayer.color === COLOR_ORDER[localSeatIdx];
          if (won) {
            soundEngine.sfxWin();
            onPayout(prizePool);
          } else {
            soundEngine.sfxLose();
          }
          onFinishMatch({
            won,
            delta: won ? prizePool - entryFee : -entryFee,
            summary: won ? `1st place in Mudo King (${stake.label})` : `${winPlayer.name} finished 1st`,
          });
        }
      } else {
        setWinner(null);
        finishedNotifiedRef.current = false;
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline, session.roomId]);

  const currentPlayer = players[turnIndex] ?? players[0];
  const isMyTurn = turnIndex === localSeatIdx;

  const advanceTurn = useCallback(
    (
      nextPlayers: MudoPlayer[],
      currIdx: number,
      bonusTurn: boolean,
      diceVal: number,
      sixStreak: number,
      msg?: string
    ) => {
      if (bonusTurn && nextPlayers[currIdx]?.rank === null) {
        setPhase('ROLL');
        phaseRef.current = 'ROLL';
        setMovableIds([]);
        const b = msg ?? `${nextPlayers[currIdx].name} earned a bonus roll!`;
        setBanner(b);
        pushOnlineState({
          players: nextPlayers,
          turnIndex: currIdx,
          diceValue: diceVal,
          phase: 'ROLL',
          consecutiveSixes: sixStreak,
          banner: b,
          winnerColor: null,
        });
        return;
      }

      setConsecutiveSixes(0);
      consecutiveSixesRef.current = 0;
      let nextIdx = (currIdx + 1) % 4;
      let guard = 0;
      while (nextPlayers[nextIdx]?.rank !== null && guard < 4) {
        nextIdx = (nextIdx + 1) % 4;
        guard++;
      }
      const b = msg ?? `${nextPlayers[nextIdx].name}'s turn to roll`;
      setTurnIndex(nextIdx);
      turnIndexRef.current = nextIdx;
      setPhase('ROLL');
      phaseRef.current = 'ROLL';
      setMovableIds([]);
      setBanner(b);
      pushOnlineState({
        players: nextPlayers,
        turnIndex: nextIdx,
        diceValue: diceVal,
        phase: 'ROLL',
        consecutiveSixes: 0,
        banner: b,
        winnerColor: null,
      });
    },
    [pushOnlineState]
  );

  /**
   * Step-by-step tile-by-tile movement animation (~140ms per hop)
   * followed by capture resolution, home arrival check, win payout, and bonus turn handling.
   */
  const executeMove = useCallback(
    (tokenId: number, rolled: number, activeIdx: number) => {
      if (movingRef.current) return;
      movingRef.current = true;
      setPhase('ANIMATING');
      phaseRef.current = 'ANIMATING';
      setMovableIds([]);

      const snapshot = playersRef.current.map((p) => ({
        ...p,
        tokens: p.tokens.map((t) => ({ ...t })),
      }));
      const mover = snapshot[activeIdx];
      if (!mover) {
        movingRef.current = false;
        return;
      }
      const tok = mover.tokens[tokenId];
      if (!tok) {
        movingRef.current = false;
        return;
      }

      const startStep = tok.step;
      const wasInYard = startStep === -1;
      const targetStep = wasInYard ? 0 : Math.min(56, startStep + rolled);
      const stepSequence: number[] = wasInYard
        ? [0]
        : Array.from({ length: targetStep - startStep }, (_, i) => startStep + i + 1);

      const finishLanding = (landedPlayers: MudoPlayer[]) => {
        const landedMover = landedPlayers[activeIdx];
        let captured = false;
        const reachedHome = targetStep === 56;
        let toastMsg = wasInYard
          ? `${landedMover.name} brought a goti out!`
          : `${landedMover.name} moved ${rolled} ${rolled === 1 ? 'step' : 'steps'}`;

        if (targetStep >= 0 && targetStep <= 50) {
          const targetIdx = getOuterIndex(landedMover.color, targetStep)!;
          const isSafe =
            START_INDEX.red === targetIdx ||
            START_INDEX.green === targetIdx ||
            START_INDEX.yellow === targetIdx ||
            START_INDEX.blue === targetIdx ||
            STAR_INDICES.has(targetIdx);
          if (!isSafe) {
            for (const opp of landedPlayers) {
              if (opp.color === landedMover.color) continue;
              for (const ot of opp.tokens) {
                if (getOuterIndex(opp.color, ot.step) === targetIdx) {
                  ot.step = -1;
                  captured = true;
                  toastMsg = `${landedMover.name} captured ${opp.name}! Bonus roll!`;
                }
              }
            }
          }
        }

        if (captured) soundEngine.sfxCapture();
        else if (reachedHome) {
          soundEngine.sfxWin();
          toastMsg = `${landedMover.name}'s goti reached Home! Bonus roll!`;
        }

        setHoppingKey(null);
        setPlayers(landedPlayers);
        playersRef.current = landedPlayers;
        movingRef.current = false;

        if (hasPlayerWon(landedMover) && landedMover.rank === null) {
          landedMover.rank = 1;
          setWinner(landedMover);
          setPhase('GAME_OVER');
          phaseRef.current = 'GAME_OVER';
          const won = activeIdx === localSeatIdx;
          if (!finishedNotifiedRef.current) {
            finishedNotifiedRef.current = true;
            if (won) {
              soundEngine.sfxWin();
              onPayout(prizePool);
              toastMsg = `Victory! You won ${prizePool.toLocaleString()} coins!`;
            } else {
              soundEngine.sfxLose();
              toastMsg = `${landedMover.name} won the ${prizePool.toLocaleString()} coin pool.`;
            }
            schedule(() => {
              onFinishMatch({
                won,
                delta: won ? prizePool - entryFee : -entryFee,
                summary: won
                  ? `1st place in Mudo King (${stake.label})`
                  : `${landedMover.name} finished 1st`,
              });
            }, 450);
          }
          setBanner(toastMsg);
          pushOnlineState({
            players: landedPlayers,
            turnIndex: activeIdx,
            diceValue: rolled,
            phase: 'GAME_OVER',
            consecutiveSixes: consecutiveSixesRef.current,
            banner: toastMsg,
            winnerColor: landedMover.color,
          });
          return;
        }

        const bonusTurn = rolled === 6 || captured || reachedHome;
        setBanner(toastMsg);
        schedule(
          () =>
            advanceTurn(
              landedPlayers,
              activeIdx,
              bonusTurn,
              rolled,
              consecutiveSixesRef.current,
              bonusTurn ? toastMsg : undefined
            ),
          320
        );
      };

      const stepMs = 140;
      const runHop = (hopIdx: number) => {
        if (!mountedRef.current) return;
        const nextStep = stepSequence[hopIdx];
        const frame = playersRef.current.map((p) => ({
          ...p,
          tokens: p.tokens.map((t) => ({ ...t })),
        }));
        frame[activeIdx].tokens[tokenId].step = nextStep;
        setPlayers(frame);
        playersRef.current = frame;
        setHoppingKey(`${mover.color}-${tokenId}`);
        soundEngine.sfxTokenStep();

        if (hopIdx + 1 < stepSequence.length) {
          schedule(() => runHop(hopIdx + 1), stepMs);
        } else {
          schedule(() => finishLanding(frame), stepMs);
        }
      };

      runHop(0);
    },
    [
      advanceTurn,
      entryFee,
      localSeatIdx,
      onFinishMatch,
      onPayout,
      prizePool,
      pushOnlineState,
      schedule,
      stake.label,
    ]
  );

  const performRoll = useCallback(() => {
    if (phaseRef.current !== 'ROLL' || rollingRef.current || movingRef.current || winner) return;
    const activeIdx = turnIndexRef.current;
    const player = playersRef.current[activeIdx];
    if (!player) return;

    const canRoll = activeIdx === localSeatIdx || (!player.isHuman && isHost);
    if (!canRoll) return;

    // Synchronous lock blocks rapid double-rolls before React re-renders
    rollingRef.current = true;
    setRolling(true);
    soundEngine.sfxDiceRoll();

    schedule(() => {
      const value = Math.floor(Math.random() * 6) + 1;
      setDiceValue(value);
      setRolling(false);
      rollingRef.current = false;

      const latestPlayers = playersRef.current;
      const activePlayer = latestPlayers[activeIdx];
      const newSixCount = value === 6 ? consecutiveSixesRef.current + 1 : 0;
      setConsecutiveSixes(newSixCount);
      consecutiveSixesRef.current = newSixCount;

      if (newSixCount >= 3) {
        soundEngine.sfxPenalty();
        const penaltyMsg = `${activePlayer.name} rolled three 6s — turn forfeited!`;
        setBanner(penaltyMsg);
        schedule(() => advanceTurn(latestPlayers, activeIdx, false, value, 0, penaltyMsg), 820);
        return;
      }

      const valid = getMovableTokenIds(activePlayer, value);
      if (valid.length === 0) {
        const noMoveMsg = `${activePlayer.name} rolled ${value} — no legal moves.`;
        setBanner(noMoveMsg);
        pushOnlineState({
          players: latestPlayers,
          turnIndex: activeIdx,
          diceValue: value,
          phase: 'ANIMATING',
          consecutiveSixes: newSixCount,
          banner: noMoveMsg,
          winnerColor: null,
        });
        schedule(() => advanceTurn(latestPlayers, activeIdx, false, value, newSixCount), 720);
        return;
      }

      if (activeIdx === localSeatIdx) {
        setMovableIds(valid);
        setPhase('MOVE');
        phaseRef.current = 'MOVE';
        const prompt =
          valid.length === 1
            ? `You rolled ${value}! Moving your only available goti...`
            : `You rolled ${value}! Tap a glowing goti to move.`;
        setBanner(prompt);
        pushOnlineState({
          players: latestPlayers,
          turnIndex: activeIdx,
          diceValue: value,
          phase: 'MOVE',
          consecutiveSixes: newSixCount,
          banner: prompt,
          winnerColor: null,
        });

        if (valid.length === 1) {
          schedule(() => {
            if (phaseRef.current === 'MOVE' && turnIndexRef.current === activeIdx) {
              executeMove(valid[0], value, activeIdx);
            }
          }, 480);
        }
      } else {
        const botMsg = `${activePlayer.name} rolled ${value}...`;
        setBanner(botMsg);
        pushOnlineState({
          players: latestPlayers,
          turnIndex: activeIdx,
          diceValue: value,
          phase: 'ANIMATING',
          consecutiveSixes: newSixCount,
          banner: botMsg,
          winnerColor: null,
        });
        const pick = chooseBotMove(latestPlayers, activePlayer.color, value, stake.botDifficulty);
        schedule(() => {
          if (pick !== null) {
            executeMove(pick, value, activeIdx);
          } else {
            advanceTurn(latestPlayers, activeIdx, false, value, newSixCount);
          }
        }, 420);
      }
    }, 460);
  }, [advanceTurn, executeMove, isHost, localSeatIdx, pushOnlineState, schedule, stake.botDifficulty, winner]);

  // Reliable bot auto-roll loop using a single dedicated ref timer
  useEffect(() => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    if (
      phase === 'ROLL' &&
      !rolling &&
      !movingRef.current &&
      !winner &&
      currentPlayer &&
      !currentPlayer.isHuman &&
      isHost
    ) {
      botTimerRef.current = window.setTimeout(() => {
        botTimerRef.current = null;
        if (mountedRef.current) performRoll();
      }, 640);
    }
    return () => {
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [currentPlayer, isHost, performRoll, phase, rolling, winner]);

  const handleTokenClick = (color: MudoColor, tokenId: number) => {
    if (phaseRef.current !== 'MOVE' || movingRef.current) return;
    if (turnIndexRef.current !== localSeatIdx) return;
    if (playersRef.current[turnIndexRef.current]?.color !== color) return;
    if (!movableIds.includes(tokenId)) return;
    executeMove(tokenId, diceValue, turnIndexRef.current);
  };

  const handleRestart = () => {
    clearAllTimers();
    if (!onChargeEntry(entryFee)) return;
    const fresh = createInitialPlayers(session.participants);
    finishedNotifiedRef.current = false;
    rollingRef.current = false;
    movingRef.current = false;
    setPlayers(fresh);
    playersRef.current = fresh;
    setTurnIndex(0);
    turnIndexRef.current = 0;
    setDiceValue(6);
    setRolling(false);
    setPhase('ROLL');
    phaseRef.current = 'ROLL';
    setMovableIds([]);
    setConsecutiveSixes(0);
    consecutiveSixesRef.current = 0;
    setWinner(null);
    setHoppingKey(null);
    setBanner('New match started — tap the dice to roll!');
    pushOnlineState({
      players: fresh,
      turnIndex: 0,
      diceValue: 6,
      phase: 'ROLL',
      consecutiveSixes: 0,
      banner: 'New match started — tap the dice to roll!',
      winnerColor: null,
    });
  };

  const copyRoomCode = () => {
    navigator.clipboard?.writeText(session.roomCode).catch(() => {});
    setCopied(true);
    soundEngine.sfxClick();
    window.setTimeout(() => setCopied(false), 1800);
  };

  const cellLookup = useMemo(() => {
    const map = new Map<
      string,
      { type: 'outer' | 'home'; color?: MudoColor; isStar?: boolean; isStart?: boolean; isSafe?: boolean }
    >();
    OUTER_TRACK.forEach((pt, idx) => {
      let startColor: MudoColor | undefined;
      COLOR_ORDER.forEach((c) => {
        if (START_INDEX[c] === idx) startColor = c;
      });
      map.set(`${pt.r}-${pt.c}`, {
        type: 'outer',
        color: startColor,
        isStar: STAR_INDICES.has(idx),
        isStart: Boolean(startColor),
        isSafe: SAFE_INDICES.has(idx),
      });
    });
    COLOR_ORDER.forEach((c) => {
      HOME_STRETCH[c].forEach((pt) => {
        map.set(`${pt.r}-${pt.c}`, { type: 'home', color: c });
      });
    });
    return map;
  }, []);

  const groupedTokens = useMemo(() => {
    const groups = new Map<string, Array<{ color: MudoColor; id: number; r: number; c: number; step: number }>>();
    for (const p of players) {
      for (const t of p.tokens) {
        const pt = getTokenCoord(t);
        const key = `${Math.round(pt.r * 10)}-${Math.round(pt.c * 10)}`;
        const arr = groups.get(key) ?? [];
        arr.push({ color: p.color, id: t.id, r: pt.r, c: pt.c, step: t.step });
        groups.set(key, arr);
      }
    }
    return groups;
  }, [players]);

  const tokenRenderList = useMemo(() => {
    const out: Array<{
      color: MudoColor;
      id: number;
      step: number;
      topPct: number;
      leftPct: number;
      offsetX: number;
      offsetY: number;
      scale: number;
    }> = [];
    groupedTokens.forEach((list) => {
      list.forEach((item, idx) => {
        const layout = getStackLayout(list.length, idx);
        out.push({
          color: item.color,
          id: item.id,
          step: item.step,
          topPct: ((item.r + 0.5) / 15) * 100,
          leftPct: ((item.c + 0.5) / 15) * 100,
          offsetX: layout.x,
          offsetY: layout.y,
          scale: layout.scale,
        });
      });
    });
    return out;
  }, [groupedTokens]);

  const readyToRoll = isMyTurn && phase === 'ROLL' && !rolling && !winner;

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col gap-4 px-3 py-4 sm:px-6 lg:pr-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl glass-panel px-4 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5 text-slate-300 transition hover:bg-white/10 hover:text-white"
            aria-label="Back to lobby"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-base font-bold text-white leading-tight truncate">
              Mudo King
            </h1>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>{stake.label}</span>
              <span aria-hidden="true">·</span>
              <span>{isOnline ? 'Live Online' : 'Vs Bots'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-amber-300">
                Pool {prizePool.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={copyRoomCode}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B0F1A]/75 border border-[#1E293B] px-3 py-1.5 font-mono text-xs font-semibold text-[#FBBF24] transition hover:border-[#FBBF24]/50 whitespace-nowrap shrink-0"
          >
            <span>{session.roomCode}</span>
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#14B8A6]" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-slate-400" />
            )}
          </button>
          {!socialOpen && (
            <button
              type="button"
              onClick={onOpenSocial}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1]/20 border border-[#6366F1]/35 px-3 py-1.5 text-xs font-semibold text-[#A5B4FC] transition hover:bg-[#6366F1]/30 whitespace-nowrap shrink-0"
            >
              <Users className="h-3.5 w-3.5" />
              <span>ChaarYaar Room</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid flex-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_310px]">
        <div className="flex flex-col items-center justify-center gap-3">
          <div className="w-full max-w-[600px] rounded-2xl border border-amber-500/25 bg-[#111624] p-2 shadow-2xl shadow-black/60 sm:p-3">
            <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-white/15 bg-[#1b2133]">
              {/* 15x15 classic Ludo grid */}
              <div className="grid h-full w-full grid-cols-[repeat(15,minmax(0,1fr))] grid-rows-[repeat(15,minmax(0,1fr))]">
                {Array.from({ length: 225 }).map((_, idx) => {
                  const r = Math.floor(idx / 15);
                  const c = idx % 15;
                  const inYard =
                    (r < 6 && c < 6) || (r < 6 && c > 8) || (r > 8 && c < 6) || (r > 8 && c > 8);
                  const inCenter = r >= 6 && r <= 8 && c >= 6 && c <= 8;
                  if (inYard || inCenter) return <div key={idx} className="bg-transparent" />;
                  const meta = cellLookup.get(`${r}-${c}`);
                  let cellBg = 'bg-[#edf1f8]';
                  if ((meta?.type === 'home' || meta?.isStart) && meta.color) {
                    cellBg = COLOR_META[meta.color].bg;
                  }
                  return (
                    <div
                      key={idx}
                      className={`relative flex items-center justify-center border-[0.5px] border-slate-900/25 ${cellBg}`}
                    >
                      {(meta?.isStar || meta?.isStart) && (
                        <Star
                          className={`h-[60%] w-[60%] ${
                            meta.isStart
                              ? 'text-white/95 fill-white/25'
                              : 'text-amber-600/85 fill-amber-400/40'
                          }`}
                          strokeWidth={1.8}
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 4 Corner Yards (background + turn glow + name strip) */}
              {(
                [
                  { color: 'red' as MudoColor, pos: 'top-0 left-0', player: players[0] },
                  { color: 'green' as MudoColor, pos: 'top-0 right-0', player: players[1] },
                  { color: 'yellow' as MudoColor, pos: 'bottom-0 right-0', player: players[2] },
                  { color: 'blue' as MudoColor, pos: 'bottom-0 left-0', player: players[3] },
                ] as const
              ).map(({ color, pos, player }) => {
                const isTurn = currentPlayer.color === color && phase !== 'GAME_OVER';
                return (
                  <div
                    key={color}
                    className={`absolute h-[40%] w-[40%] p-[3%] ${pos}`}
                    style={{ background: COLOR_META[color].darkHex }}
                  >
                    <div
                      className={`relative h-full w-full rounded-xl border-2 bg-[#0f1320]/92 transition-all ${
                        isTurn
                          ? 'border-amber-300 shadow-[0_0_22px_rgba(251,191,36,0.4)]'
                          : 'border-white/15'
                      }`}
                    >
                      <div className="pointer-events-none absolute bottom-1 inset-x-1 truncate text-center text-[10px] font-semibold tracking-wide text-slate-100 sm:text-xs">
                        {player.name}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Resting Yard Slot Rings — rendered directly from YARD_SLOTS so rings & gotis align dead-center at EVERY screen size */}
              {COLOR_ORDER.map((color) =>
                YARD_SLOTS[color].map((slot, i) => (
                  <div
                    key={`slot-${color}-${i}`}
                    className="pointer-events-none absolute h-[7.6%] w-[7.6%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-inner"
                    style={{
                      top: `${((slot.r + 0.5) / 15) * 100}%`,
                      left: `${((slot.c + 0.5) / 15) * 100}%`,
                      borderColor: `${COLOR_META[color].hex}b0`,
                      background: `radial-gradient(circle at 35% 35%, ${COLOR_META[color].hex}38, rgba(11,15,26,0.72))`,
                    }}
                  />
                ))
              )}

              {/* Center Home Triangles */}
              <div className="pointer-events-none absolute top-[40%] left-[40%] h-[20%] w-[20%] overflow-hidden border border-white/25 bg-[#0d111a]">
                <svg viewBox="0 0 100 100" className="h-full w-full">
                  <polygon points="0,0 50,50 0,100" fill={COLOR_META.red.hex} />
                  <polygon points="0,0 100,0 50,50" fill={COLOR_META.green.hex} />
                  <polygon points="100,0 100,100 50,50" fill={COLOR_META.yellow.hex} />
                  <polygon points="0,100 100,100 50,50" fill={COLOR_META.blue.hex} />
                  <circle cx="50" cy="50" r="14" fill="#0b0f1a" stroke="#fbbf24" strokeWidth="2.8" />
                </svg>
              </div>

              {/* Glossy SVG Pawn Gotis */}
              {tokenRenderList.map((tok) => {
                const isMovable =
                  phase === 'MOVE' &&
                  isMyTurn &&
                  currentPlayer.color === tok.color &&
                  movableIds.includes(tok.id);
                const meta = COLOR_META[tok.color];
                const isHopping = hoppingKey === `${tok.color}-${tok.id}`;
                return (
                  <button
                    key={`${tok.color}-${tok.id}`}
                    type="button"
                    onClick={() => handleTokenClick(tok.color, tok.id)}
                    disabled={!isMovable}
                    aria-label={`${meta.label} goti ${tok.id + 1}`}
                    className={`absolute flex h-[6.8%] w-[5.8%] items-center justify-center transition-[top,left,transform] duration-[135ms] ease-out focus:outline-none ${
                      isMovable ? 'z-40 cursor-pointer' : 'z-20 cursor-default'
                    }`}
                    style={{
                      top: `${tok.topPct}%`,
                      left: `${tok.leftPct}%`,
                      transform: `translate(calc(-50% + ${tok.offsetX}%), calc(-50% + ${tok.offsetY}%)) scale(${
                        isMovable ? Math.max(tok.scale, 1.05) : tok.scale
                      })`,
                    }}
                  >
                    {/* Beacon halo rendered on a separate ring layer so it never shifts token transform */}
                    {isMovable && (
                      <span className="pointer-events-none absolute -inset-[10%] rounded-full animate-token-beacon" />
                    )}
                    <span className={`block h-full w-full ${isHopping ? 'animate-goti-hop' : ''}`}>
                      <GotiPawnSvg color={tok.color} hex={meta.hex} darkHex={meta.darkHex} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex w-full max-w-[600px] items-center justify-between gap-3 rounded-xl glass-panel px-4 py-2.5 text-sm">
            <span className="font-medium text-slate-100 truncate">{banner}</span>
            <span className="shrink-0 font-mono text-xs text-slate-400">
              {consecutiveSixes > 0 ? `Six streak: ${consecutiveSixes}/3` : currentPlayer.name}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="glass-card rounded-2xl p-5 flex flex-col items-center gap-4 text-center">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: COLOR_META[currentPlayer.color].hex }}
              />
              <span>{isMyTurn ? 'Your Turn' : `${currentPlayer.name}'s Turn`}</span>
              <span aria-hidden="true">·</span>
              <span>
                {phase === 'MOVE'
                  ? 'Pick Goti'
                  : phase === 'ROLL'
                  ? 'Roll Dice'
                  : phase === 'GAME_OVER'
                  ? 'Finished'
                  : 'Moving'}
              </span>
            </div>

            <DiceFace
              value={diceValue}
              rolling={rolling}
              readyToRoll={readyToRoll}
              accentHex={COLOR_META[currentPlayer.color].hex}
              onClick={performRoll}
              disabled={!readyToRoll}
            />

            <button
              type="button"
              onClick={performRoll}
              disabled={!readyToRoll}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition whitespace-nowrap ${
                readyToRoll
                  ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/25 hover:bg-amber-400 active:scale-[0.98]'
                  : 'bg-white/5 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Dices className="h-4 w-4" />
              <span>
                {rolling
                  ? 'Rolling...'
                  : phase === 'MOVE'
                  ? 'Select a Glowing Goti'
                  : isMyTurn
                  ? 'Roll Dice'
                  : `Waiting for ${currentPlayer.name}`}
              </span>
            </button>

            <div className="flex w-full items-center justify-between border-t border-white/10 pt-3 text-xs text-slate-400">
              <span>
                Entry: <strong className="font-mono text-slate-200">{entryFee}</strong>
              </span>
              <span>
                Prize: <strong className="font-mono text-amber-300">{prizePool}</strong>
              </span>
            </div>
          </div>

          <div className="glass-card rounded-2xl p-4 flex flex-col gap-2.5">
            <h2 className="font-display text-sm font-semibold text-white">Players</h2>
            {players.map((p, idx) => {
              const homeCount = p.tokens.filter((t) => t.step === 56).length;
              const activeCount = p.tokens.filter((t) => t.step >= 0 && t.step < 56).length;
              const isCurr = p.color === currentPlayer.color && !winner;
              return (
                <div
                  key={p.color}
                  className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 transition ${
                    isCurr ? 'bg-white/10 ring-1 ring-amber-400/50' : 'bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarView avatarId={p.avatarId} name={p.name} size="sm" speaking={isCurr} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100 truncate">
                        <span>{p.name}</span>
                        {idx === localSeatIdx && (
                          <span className="text-[11px] font-normal text-amber-300">(You)</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono tabular-nums">
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ background: COLOR_META[p.color].hex }}
                        />
                        <span>{activeCount} on board</span>
                        <span aria-hidden="true">·</span>
                        <span>{homeCount}/4 home</span>
                      </div>
                    </div>
                  </div>
                  {p.rank === 1 && <Trophy className="h-4 w-4 text-amber-400 shrink-0" />}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {winner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl glass-card p-6 text-center shadow-2xl animate-pop-in">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400">
              <Trophy className="h-8 w-8" />
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              {winner.color === COLOR_ORDER[localSeatIdx] ? 'You Won!' : `${winner.name} Wins`}
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">
              {winner.color === COLOR_ORDER[localSeatIdx]
                ? `Prize pool of ${prizePool.toLocaleString()} coins added to your wallet.`
                : `Better luck next roll!`}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-white/5 py-2.5 font-mono text-sm font-semibold">
              <CycCoinIcon className="h-[18px] w-[18px]" />
              <span
                className={
                  winner.color === COLOR_ORDER[localSeatIdx] ? 'text-emerald-400' : 'text-rose-400'
                }
              >
                {winner.color === COLOR_ORDER[localSeatIdx]
                  ? `+${(prizePool - entryFee).toLocaleString()}`
                  : `-${entryFee.toLocaleString()}`}{' '}
                net coins
              </span>
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={onExit}
                className="flex-1 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15"
              >
                Lobby
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={handleRestart}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Play Again</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
