import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Coins, Copy, Check, Dices, RotateCcw, Star, Trophy, Users } from 'lucide-react';
import { STAKE_TIERS, type ActiveRoomSession } from '../../../types/game';
import { soundEngine } from '../../../services/soundService';
import { AvatarView } from '../../ui/AvatarView';
import {
  COLOR_META,
  COLOR_ORDER,
  OUTER_TRACK,
  HOME_STRETCH,
  STAR_INDICES,
  START_INDEX,
  chooseBotMove,
  createInitialPlayers,
  getMovableTokenIds,
  getOuterIndex,
  getTokenCoord,
  hasPlayerWon,
  type MudoColor,
  type MudoPlayer,
} from './mudoEngine';

interface MudoKingGameProps {
  session: ActiveRoomSession;
  onExit: () => void;
  onFinishMatch: (result: { won: boolean; delta: number; summary: string }) => void;
  onOpenSocial: () => void;
  onChargeEntry: (amount: number) => boolean;
  onPayout: (amount: number) => void;
  socialOpen: boolean;
}

function DiceFace({ value, rolling }: { value: number; rolling: boolean }) {
  const pips: Record<number, number[][]> = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[28, 28], [50, 50], [72, 72]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
  };
  return (
    <div
      className={`relative h-14 w-14 rounded-xl bg-gradient-to-br from-amber-100 via-amber-50 to-amber-200 shadow-lg ring-2 ring-amber-400/60 ${
        rolling ? 'animate-dice-tumble' : ''
      }`}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full">
        {(pips[value] ?? pips[6]).map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="9" fill="#1e293b" />
        ))}
      </svg>
    </div>
  );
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

  const [players, setPlayers] = useState<MudoPlayer[]>(() => createInitialPlayers(session.participants));
  const [turnIndex, setTurnIndex] = useState<number>(0);
  const [diceValue, setDiceValue] = useState<number>(6);
  const [rolling, setRolling] = useState<boolean>(false);
  const [phase, setPhase] = useState<'ROLL' | 'MOVE' | 'ANIMATING' | 'GAME_OVER'>('ROLL');
  const [movableIds, setMovableIds] = useState<number[]>([]);
  const [consecutiveSixes, setConsecutiveSixes] = useState<number>(0);
  const [banner, setBanner] = useState<string>('Your turn — roll the dice!');
  const [winner, setWinner] = useState<MudoPlayer | null>(null);
  const [copied, setCopied] = useState(false);

  const timersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);
  const chargedRef = useRef(false);
  const phaseRef = useRef(phase);
  const turnIndexRef = useRef(turnIndex);

  useEffect(() => {
    phaseRef.current = phase;
    turnIndexRef.current = turnIndex;
  }, [phase, turnIndex]);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    if (!chargedRef.current) {
      chargedRef.current = true;
      onChargeEntry(entryFee);
    }
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentPlayer = players[turnIndex];

  const advanceTurn = useCallback(
    (nextPlayers: MudoPlayer[], currIdx: number, bonusTurn: boolean, msg?: string) => {
      if (bonusTurn && nextPlayers[currIdx].rank === null) {
        setConsecutiveSixes((c) => c);
        setPhase('ROLL');
        setMovableIds([]);
        setBanner(msg ?? `${nextPlayers[currIdx].name} earned a bonus roll!`);
        return;
      }
      setConsecutiveSixes(0);
      let nextIdx = (currIdx + 1) % 4;
      let guard = 0;
      while (nextPlayers[nextIdx].rank !== null && guard < 4) {
        nextIdx = (nextIdx + 1) % 4;
        guard++;
      }
      setTurnIndex(nextIdx);
      setPhase('ROLL');
      setMovableIds([]);
      setBanner(msg ?? `${nextPlayers[nextIdx].name}'s turn to roll`);
    },
    []
  );

  const executeMove = useCallback(
    (tokenId: number, rolled: number, activeIdx: number) => {
      setPhase('ANIMATING');
      setMovableIds([]);

      setPlayers((prev) => {
        const next = prev.map((p) => ({
          ...p,
          tokens: p.tokens.map((t) => ({ ...t })),
        }));
        const mover = next[activeIdx];
        const tok = mover.tokens[tokenId];
        const wasInYard = tok.step === -1;
        const targetStep = wasInYard ? 0 : tok.step + rolled;

        tok.step = targetStep;
        soundEngine.sfxTokenStep();

        let captured = false;
        let reachedHome = targetStep === 56;
        let toastMsg = `${mover.name} moved a token`;

        if (wasInYard) {
          toastMsg = `${mover.name} deployed a token!`;
        }

        // Check capture on outer track
        if (targetStep >= 0 && targetStep <= 50) {
          const targetIdx = getOuterIndex(mover.color, targetStep)!;
          const isSafe = START_INDEX.red === targetIdx || START_INDEX.green === targetIdx || START_INDEX.yellow === targetIdx || START_INDEX.blue === targetIdx || STAR_INDICES.has(targetIdx);
          if (!isSafe) {
            for (const opp of next) {
              if (opp.color === mover.color) continue;
              for (const ot of opp.tokens) {
                if (getOuterIndex(opp.color, ot.step) === targetIdx) {
                  ot.step = -1;
                  captured = true;
                  toastMsg = `${mover.name} captured ${opp.name}! Bonus turn!`;
                }
              }
            }
          }
        }

        if (captured) {
          soundEngine.sfxCapture();
        } else if (reachedHome) {
          soundEngine.sfxWin();
          toastMsg = `${mover.name} reached Home! Bonus turn!`;
        }

        // Check win
        if (hasPlayerWon(mover) && mover.rank === null) {
          mover.rank = 1;
          setWinner(mover);
          setPhase('GAME_OVER');
          const won = mover.isHuman;
          if (won) {
            soundEngine.sfxWin();
            onPayout(prizePool);
            setBanner(`Victory! You won ${prizePool.toLocaleString()} coins!`);
          } else {
            soundEngine.sfxLose();
            setBanner(`${mover.name} won the ${prizePool.toLocaleString()} coin prize pool.`);
          }
          schedule(() => {
            onFinishMatch({
              won,
              delta: won ? prizePool - entryFee : -entryFee,
              summary: won ? `1st place in Mudo King (${stake.label})` : `${mover.name} finished 1st`,
            });
          }, 500);
          return next;
        }

        const bonusTurn = rolled === 6 || captured || reachedHome;
        schedule(() => advanceTurn(next, activeIdx, bonusTurn, bonusTurn ? toastMsg : undefined), 360);
        setBanner(toastMsg);
        return next;
      });
    },
    [advanceTurn, entryFee, onFinishMatch, onPayout, prizePool, schedule, stake.label]
  );

  const performRoll = useCallback(() => {
    if (phase !== 'ROLL' || rolling || winner) return;
    setRolling(true);
    soundEngine.sfxDiceRoll();

    const activeIdx = turnIndex;
    const player = players[activeIdx];

    schedule(() => {
      const value = Math.floor(Math.random() * 6) + 1;
      setDiceValue(value);
      setRolling(false);

      const newSixCount = value === 6 ? consecutiveSixes + 1 : 0;
      setConsecutiveSixes(newSixCount);

      if (newSixCount >= 3) {
        soundEngine.sfxPenalty();
        setBanner(`${player.name} rolled three 6s — turn forfeited!`);
        schedule(() => advanceTurn(players, activeIdx, false, `Three 6s penalty! Next player's turn`), 850);
        return;
      }

      const valid = getMovableTokenIds(player, value);
      if (valid.length === 0) {
        setBanner(`${player.name} rolled ${value} — no valid moves.`);
        schedule(() => advanceTurn(players, activeIdx, false), 700);
        return;
      }

      if (player.isHuman) {
        setMovableIds(valid);
        setPhase('MOVE');
        if (valid.length === 1) {
          setBanner(`You rolled ${value}! Moving your only available token...`);
          schedule(() => {
            if (phaseRef.current === 'MOVE' && turnIndexRef.current === activeIdx) {
              executeMove(valid[0], value, activeIdx);
            }
          }, 650);
        } else {
          setBanner(`You rolled ${value}! Choose a glowing token to move.`);
        }
      } else {
        setBanner(`${player.name} rolled ${value}...`);
        const pick = chooseBotMove(players, player.color, value, stake.botDifficulty);
        schedule(() => {
          if (pick !== null) {
            executeMove(pick, value, activeIdx);
          } else {
            advanceTurn(players, activeIdx, false);
          }
        }, 550);
      }
    }, 420);
  }, [advanceTurn, consecutiveSixes, executeMove, phase, players, rolling, schedule, stake.botDifficulty, turnIndex, winner]);

  // Auto-roll for bots
  useEffect(() => {
    if (phase === 'ROLL' && !rolling && !winner && currentPlayer && !currentPlayer.isHuman) {
      const id = schedule(() => {
        performRoll();
      }, 650);
      return () => window.clearTimeout(id);
    }
  }, [currentPlayer, performRoll, phase, rolling, schedule, winner]);

  const handleTokenClick = (color: MudoColor, tokenId: number) => {
    if (phase !== 'MOVE' || !currentPlayer.isHuman || currentPlayer.color !== color) return;
    if (!movableIds.includes(tokenId)) return;
    executeMove(tokenId, diceValue, turnIndex);
  };

  const handleRestart = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (!onChargeEntry(entryFee)) return;
    setPlayers(createInitialPlayers(session.participants));
    setTurnIndex(0);
    setDiceValue(6);
    setRolling(false);
    setPhase('ROLL');
    setMovableIds([]);
    setConsecutiveSixes(0);
    setWinner(null);
    setBanner('New match started — roll the dice!');
  };

  const copyRoomCode = () => {
    navigator.clipboard?.writeText(session.roomCode).catch(() => {});
    setCopied(true);
    soundEngine.sfxClick();
    window.setTimeout(() => setCopied(false), 1800);
  };

  // Precompute cell metadata for 15x15 grid
  const cellLookup = useMemo(() => {
    const map = new Map<string, { type: 'outer' | 'home'; color?: MudoColor; isStar?: boolean; isStart?: boolean; outerIdx?: number }>();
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
        outerIdx: idx,
      });
    });
    COLOR_ORDER.forEach((c) => {
      HOME_STRETCH[c].forEach((pt) => {
        map.set(`${pt.r}-${pt.c}`, { type: 'home', color: c });
      });
    });
    return map;
  }, []);

  // Group tokens by rounded cell coordinate to fan stacked tokens cleanly
  const groupedTokens = useMemo(() => {
    const groups = new Map<string, Array<{ color: MudoColor; id: number; r: number; c: number; step: number }>>();
    for (const p of players) {
      for (const t of p.tokens) {
        const pt = getTokenCoord(t);
        const key = `${Math.round(pt.r * 2)}-${Math.round(pt.c * 2)}`;
        const arr = groups.get(key) ?? [];
        arr.push({ color: p.color, id: t.id, r: pt.r, c: pt.c, step: t.step });
        groups.set(key, arr);
      }
    }
    return groups;
  }, [players]);

  const tokenRenderList = useMemo(() => {
    const out: Array<{ color: MudoColor; id: number; topPct: number; leftPct: number; offsetX: number; offsetY: number; scale: number; step: number }> = [];
    groupedTokens.forEach((list) => {
      list.forEach((item, idx) => {
        let offsetX = 0;
        let offsetY = 0;
        let scale = 1;
        if (list.length === 2) {
          offsetX = idx === 0 ? -22 : 22;
          scale = 0.78;
        } else if (list.length === 3) {
          offsetX = idx === 0 ? -22 : idx === 1 ? 22 : 0;
          offsetY = idx === 2 ? 22 : -14;
          scale = 0.7;
        } else if (list.length >= 4) {
          offsetX = idx % 2 === 0 ? -22 : 22;
          offsetY = idx < 2 ? -22 : 22;
          scale = 0.65;
        }
        out.push({
          color: item.color,
          id: item.id,
          topPct: ((item.r + 0.5) / 15) * 100,
          leftPct: ((item.c + 0.5) / 15) * 100,
          offsetX,
          offsetY,
          scale,
          step: item.step,
        });
      });
    });
    return out;
  }, [groupedTokens]);

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col gap-4 px-3 py-4 sm:px-6 lg:pr-6">
      {/* Top Compact Room Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl glass-panel px-4 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onExit}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5 text-slate-300 transition hover:bg-white/10 hover:text-white"
            aria-label="Back to lobby"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-base font-bold text-white leading-tight truncate">Mudo King</h1>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>{stake.label}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-amber-300">Pool {prizePool.toLocaleString()}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={copyRoomCode}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-1.5 font-mono text-xs font-medium text-slate-200 transition hover:bg-white/10 whitespace-nowrap shrink-0"
            title="Copy room code"
          >
            <span>Room {session.roomCode}</span>
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-slate-400" />}
          </button>
          {!socialOpen && (
            <button
              onClick={onOpenSocial}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-500/20 px-3 py-1.5 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/30 whitespace-nowrap shrink-0"
            >
              <Users className="h-3.5 w-3.5" />
              <span>Social</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid flex-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_310px]">
        {/* Ludo Board Area */}
        <div className="flex flex-col items-center justify-center gap-3">
          <div className="w-full max-w-[600px] rounded-2xl border border-amber-500/20 bg-[#141824] p-2 shadow-2xl shadow-black/50 sm:p-3">
            <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-white/10 bg-[#1b2133]">
              {/* 15x15 Grid Cells */}
              <div className="grid h-full w-full grid-cols-[repeat(15,minmax(0,1fr))] grid-rows-[repeat(15,minmax(0,1fr))]">
                {Array.from({ length: 225 }).map((_, idx) => {
                  const r = Math.floor(idx / 15);
                  const c = idx % 15;
                  // Skip inside 6x6 yards and 3x3 center — overlaid cleanly below
                  const inYard = (r < 6 && c < 6) || (r < 6 && c > 8) || (r > 8 && c < 6) || (r > 8 && c > 8);
                  const inCenter = r >= 6 && r <= 8 && c >= 6 && c <= 8;
                  if (inYard || inCenter) {
                    return <div key={idx} className="bg-transparent" />;
                  }
                  const meta = cellLookup.get(`${r}-${c}`);
                  let cellBg = 'bg-[#e9edf5]';
                  if (meta?.type === 'home' && meta.color) {
                    cellBg = COLOR_META[meta.color].bg;
                  } else if (meta?.isStart && meta.color) {
                    cellBg = COLOR_META[meta.color].bg;
                  }

                  return (
                    <div
                      key={idx}
                      className={`relative flex items-center justify-center border-[0.5px] border-slate-900/25 ${cellBg}`}
                    >
                      {(meta?.isStar || meta?.isStart) && (
                        <Star
                          className={`h-[62%] w-[62%] ${meta.isStart ? 'text-white/90 fill-white/25' : 'text-amber-600/80 fill-amber-400/40'}`}
                          strokeWidth={1.8}
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 4 Corner Yards */}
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
                    className={`absolute h-[40%] w-[40%] p-[3.2%] ${pos}`}
                    style={{ background: COLOR_META[color].darkHex }}
                  >
                    <div
                      className={`relative h-full w-full rounded-xl border-2 bg-[#0f1320]/90 transition-all ${
                        isTurn ? 'border-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.35)]' : 'border-white/15'
                      }`}
                    >
                      {/* 4 recessed token sockets */}
                      {[
                        'top-[22%] left-[22%]',
                        'top-[22%] right-[22%]',
                        'bottom-[22%] left-[22%]',
                        'bottom-[22%] right-[22%]',
                      ].map((sp, i) => (
                        <div
                          key={i}
                          className={`absolute h-[26%] w-[26%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 opacity-60 ${sp}`}
                          style={{
                            top: i < 2 ? '28%' : '72%',
                            left: i % 2 === 0 ? '28%' : '72%',
                            borderColor: COLOR_META[color].hex,
                            background: `${COLOR_META[color].hex}1a`,
                          }}
                        />
                      ))}
                      <div className="pointer-events-none absolute bottom-1 inset-x-0 text-center text-[10px] font-semibold tracking-wide text-slate-200/90 sm:text-xs">
                        {player.name}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Center Home Triangles (3x3 = 20% x 20%) */}
              <div className="pointer-events-none absolute top-[40%] left-[40%] h-[20%] w-[20%] overflow-hidden border border-white/20 bg-[#0d111a]">
                <svg viewBox="0 0 100 100" className="h-full w-full">
                  <polygon points="0,0 50,50 0,100" fill={COLOR_META.red.hex} />
                  <polygon points="0,0 100,0 50,50" fill={COLOR_META.green.hex} />
                  <polygon points="100,0 100,100 50,50" fill={COLOR_META.yellow.hex} />
                  <polygon points="0,100 100,100 50,50" fill={COLOR_META.blue.hex} />
                  <circle cx="50" cy="50" r="14" fill="#090b12" stroke="#f59e0b" strokeWidth="2.5" />
                </svg>
              </div>

              {/* Tokens Layer */}
              {tokenRenderList.map((tok) => {
                const isMovable =
                  phase === 'MOVE' &&
                  currentPlayer.isHuman &&
                  currentPlayer.color === tok.color &&
                  movableIds.includes(tok.id);
                const meta = COLOR_META[tok.color];

                return (
                  <button
                    key={`${tok.color}-${tok.id}`}
                    type="button"
                    onClick={() => handleTokenClick(tok.color, tok.id)}
                    disabled={!isMovable}
                    aria-label={`${meta.label} token ${tok.id + 1}`}
                    className={`absolute flex h-[5.8%] w-[5.8%] items-center justify-center rounded-full border-2 border-white shadow-md transition-all duration-300 ease-out ${
                      isMovable
                        ? 'z-30 cursor-pointer animate-token-beacon ring-2 ring-amber-300'
                        : 'z-20 cursor-default'
                    }`}
                    style={{
                      top: `${tok.topPct}%`,
                      left: `${tok.leftPct}%`,
                      transform: `translate(calc(-50% + ${tok.offsetX}%), calc(-50% + ${tok.offsetY}%)) scale(${tok.scale})`,
                      background: `radial-gradient(circle at 32% 28%, #ffffff 0%, ${meta.hex} 42%, ${meta.darkHex} 100%)`,
                    }}
                  >
                    <span className="h-[34%] w-[34%] rounded-full bg-white/85 shadow-inner" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Status Line */}
          <div className="flex w-full max-w-[600px] items-center justify-between gap-3 rounded-xl glass-panel px-4 py-2.5 text-sm">
            <span className="font-medium text-slate-100 truncate">{banner}</span>
            <span className="shrink-0 font-mono text-xs text-slate-400">
              {consecutiveSixes > 0 ? `Six streak: ${consecutiveSixes}/3` : `${currentPlayer.name}`}
            </span>
          </div>
        </div>

        {/* Right Controls & Players Panel */}
        <div className="flex flex-col gap-4">
          {/* Dice Action Card */}
          <div className="glass-card rounded-2xl p-5 flex flex-col items-center gap-4 text-center">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: COLOR_META[currentPlayer.color].hex }}
              />
              <span>{currentPlayer.isHuman ? 'Your Turn' : `${currentPlayer.name}'s Turn`}</span>
              <span aria-hidden="true">·</span>
              <span>{phase === 'MOVE' ? 'Pick Token' : phase === 'ROLL' ? 'Roll Dice' : phase === 'GAME_OVER' ? 'Finished' : 'Moving'}</span>
            </div>

            <DiceFace value={diceValue} rolling={rolling} />

            <button
              onClick={performRoll}
              disabled={!currentPlayer.isHuman || phase !== 'ROLL' || rolling || Boolean(winner)}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition whitespace-nowrap ${
                currentPlayer.isHuman && phase === 'ROLL' && !rolling && !winner
                  ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/25 hover:bg-amber-400 active:scale-[0.98]'
                  : 'bg-white/5 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Dices className="h-4 w-4" />
              <span>{rolling ? 'Rolling...' : phase === 'MOVE' ? 'Select Token' : currentPlayer.isHuman ? 'Roll Dice' : `${currentPlayer.name} Rolling`}</span>
            </button>

            <div className="flex w-full items-center justify-between border-t border-white/10 pt-3 text-xs text-slate-400">
              <span>Entry: <strong className="font-mono text-slate-200">{entryFee}</strong></span>
              <span>Prize: <strong className="font-mono text-amber-300">{prizePool}</strong></span>
            </div>
          </div>

          {/* Player Standings */}
          <div className="glass-card rounded-2xl p-4 flex flex-col gap-2.5">
            <h2 className="font-display text-sm font-semibold text-white">Players</h2>
            {players.map((p) => {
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
                        {p.isHuman && <span className="text-[11px] font-normal text-amber-300">(You)</span>}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono tabular-nums">
                        <span className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR_META[p.color].hex }} />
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

      {/* Win Modal Overlay */}
      {winner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl glass-card p-6 text-center shadow-2xl animate-pop-in">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400">
              <Trophy className="h-8 w-8" />
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              {winner.isHuman ? 'You Won!' : `${winner.name} Wins`}
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">
              {winner.isHuman
                ? `Prize pool of ${prizePool.toLocaleString()} coins added to your wallet.`
                : `Better luck next roll! Try another round to win ${prizePool.toLocaleString()} coins.`}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-white/5 py-2.5 font-mono text-sm font-semibold">
              <Coins className="h-4 w-4 text-amber-400" />
              <span className={winner.isHuman ? 'text-emerald-400' : 'text-rose-400'}>
                {winner.isHuman ? `+${(prizePool - entryFee).toLocaleString()}` : `-${entryFee.toLocaleString()}`} net coins
              </span>
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                onClick={onExit}
                className="flex-1 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15"
              >
                Lobby
              </button>
              <button
                onClick={handleRestart}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Play Again</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
