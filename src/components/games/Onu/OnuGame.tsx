import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  Coins,
  Copy,
  Layers,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { STAKE_TIERS, type ActiveRoomSession } from '../../../types/game';
import { soundEngine } from '../../../services/soundService';
import { subscribeGameState, writeGameState } from '../../../services/roomService';
import { AvatarView } from '../../ui/AvatarView';
import {
  ONU_COLORS,
  ONU_COLOR_STYLE,
  buildOnuDeck,
  canPlayOnuCard,
  chooseBotOnuCard,
  chooseMostCommonColor,
  formatOnuValue,
  shuffle,
  type OnuCard,
  type OnuColor,
  type OnuPlayer,
} from './onuEngine';

interface OnuSyncedState {
  players: OnuPlayer[];
  drawPile: OnuCard[];
  discardPile: OnuCard[];
  activeColor: OnuColor;
  turnIdx: number;
  direction: 1 | -1;
  statusMsg: string;
  winnerId: string | null;
  revision: number;
}

interface OnuGameProps {
  session: ActiveRoomSession;
  onExit: () => void;
  onFinishMatch: (result: { won: boolean; delta: number; summary: string }) => void;
  onOpenSocial: () => void;
  onChargeEntry: (amount: number) => boolean;
  onPayout: (amount: number) => void;
  socialOpen: boolean;
}

function OnuCardFace({
  card,
  playable = false,
  dimmed = false,
  onClick,
  size = 'md',
}: {
  card: OnuCard;
  playable?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
  size?: 'sm' | 'md' | 'lg';
}) {
  const style = ONU_COLOR_STYLE[card.color];
  const sizeClass =
    size === 'lg'
      ? 'h-32 w-22 sm:h-36 sm:w-24'
      : size === 'sm'
      ? 'h-16 w-11 text-xs'
      : 'h-26 w-18 sm:h-30 sm:w-20';

  const renderGlyph = () => {
    const iconCls = size === 'lg' ? 'h-8 w-8' : 'h-6 w-6';
    if (card.value === 'skip') return <Ban className={iconCls} strokeWidth={2.5} />;
    if (card.value === 'reverse') return <RotateCw className={iconCls} strokeWidth={2.5} />;
    if (card.value === 'wild') return <Sparkles className={iconCls} strokeWidth={2.2} />;
    if (card.value === 'wild4') {
      return <span className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">+4</span>;
    }
    if (card.value === 'draw2') {
      return <span className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">+2</span>;
    }
    return <span className="font-display text-3xl sm:text-4xl font-extrabold leading-none">{card.value}</span>;
  };

  const label = formatOnuValue(card.value);
  const bgStyle =
    card.color === 'wild'
      ? 'linear-gradient(135deg, #e11d48 0%, #d97706 33%, #059669 66%, #0284c7 100%)'
      : `linear-gradient(160deg, ${style.hex} 0%, ${style.darkHex} 100%)`;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick || !playable}
      aria-label={`${style.label} ${label}`}
      className={`group relative flex shrink-0 flex-col items-center justify-center rounded-xl border-2 p-1.5 text-white shadow-lg transition-all duration-150 select-none ${sizeClass} ${
        playable
          ? 'cursor-pointer border-amber-300 shadow-amber-500/30 hover:-translate-y-3 hover:scale-105'
          : dimmed
          ? 'border-white/15 opacity-45 cursor-not-allowed'
          : 'border-white/25 cursor-default'
      }`}
      style={{ background: bgStyle }}
    >
      <div className="pointer-events-none absolute top-1 left-1.5 font-mono text-[10px] font-bold leading-none drop-shadow">{label}</div>
      <div className="pointer-events-none absolute bottom-1 right-1.5 rotate-180 font-mono text-[10px] font-bold leading-none drop-shadow">{label}</div>
      <div className="flex h-[68%] w-[78%] -rotate-12 items-center justify-center rounded-full bg-slate-950/35 ring-1 ring-white/25 backdrop-blur-[2px]">
        <div className="rotate-12 drop-shadow-md">{renderGlyph()}</div>
      </div>
    </button>
  );
}

function createInitialOnuState(participants: ActiveRoomSession['participants']) {
  const deck = buildOnuDeck();
  const players: OnuPlayer[] = participants.slice(0, 4).map((p) => ({
    id: p.id,
    name: p.name,
    avatarId: p.avatarId,
    isHuman: p.isHuman,
    hand: deck.splice(0, 7),
    calledOnu: false,
  }));

  let firstIdx = deck.findIndex((c) => c.color !== 'wild');
  if (firstIdx < 0) firstIdx = 0;
  const firstCard = deck.splice(firstIdx, 1)[0];
  return {
    players,
    drawPile: deck,
    discardPile: [firstCard],
    activeColor: (firstCard.color === 'wild' ? 'red' : firstCard.color) as OnuColor,
  };
}

export function OnuGame({
  session,
  onExit,
  onFinishMatch,
  onOpenSocial,
  onChargeEntry,
  onPayout,
  socialOpen,
}: OnuGameProps) {
  const stake = STAKE_TIERS[session.stakeTier];
  const entryFee = stake.entryFee.onu;
  const prizePool = entryFee * stake.prizeMultiplier;

  const isOnline = Boolean(session.isOnline && session.roomId);
  const isHost = !isOnline || session.hostUid === session.localUid;
  const localSeatIdx = Math.max(
    0,
    session.participants.findIndex((p) => (isOnline ? p.id === session.localUid : p.isHuman))
  );

  const initialRef = useRef(createInitialOnuState(session.participants));
  const [players, setPlayers] = useState<OnuPlayer[]>(initialRef.current.players);
  const [drawPile, setDrawPile] = useState<OnuCard[]>(initialRef.current.drawPile);
  const [discardPile, setDiscardPile] = useState<OnuCard[]>(initialRef.current.discardPile);
  const [activeColor, setActiveColor] = useState<OnuColor>(initialRef.current.activeColor);
  const [turnIdx, setTurnIdx] = useState<number>(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [statusMsg, setStatusMsg] = useState<string>('Match ready — play a matching card or draw.');
  const [wildPickerCard, setWildPickerCard] = useState<OnuCard | null>(null);
  const [winner, setWinner] = useState<OnuPlayer | null>(null);
  const [hasDrawnThisTurn, setHasDrawnThisTurn] = useState<boolean>(false);
  const [copied, setCopied] = useState(false);

  const timersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);
  const chargedRef = useRef(false);
  const revisionRef = useRef(0);
  const finishedNotifiedRef = useRef(false);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const pushOnlineState = useCallback(
    (snapshot: Omit<OnuSyncedState, 'revision'>) => {
      if (!isOnline || !session.roomId) return;
      revisionRef.current += 1;
      void writeGameState<OnuSyncedState>(session.roomId, {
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
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isOnline || !session.roomId) return;
    if (isHost) {
      pushOnlineState({
        players: initialRef.current.players,
        drawPile: initialRef.current.drawPile,
        discardPile: initialRef.current.discardPile,
        activeColor: initialRef.current.activeColor,
        turnIdx: 0,
        direction: 1,
        statusMsg: `${initialRef.current.players[0]?.name ?? 'Host'}'s turn to play.`,
        winnerId: null,
      });
    }

    const unsub = subscribeGameState<OnuSyncedState>(session.roomId, (remote) => {
      if (!remote || !Array.isArray(remote.players)) return;
      if (remote.revision <= revisionRef.current) return;
      revisionRef.current = remote.revision;
      setPlayers(remote.players);
      setDrawPile(Array.isArray(remote.drawPile) ? remote.drawPile : []);
      setDiscardPile(Array.isArray(remote.discardPile) ? remote.discardPile : []);
      setActiveColor(remote.activeColor);
      setTurnIdx(remote.turnIdx);
      setDirection(remote.direction);
      setStatusMsg(remote.statusMsg);
      setHasDrawnThisTurn(false);

      if (remote.winnerId) {
        const winPlayer = remote.players.find((p) => p.id === remote.winnerId) ?? null;
        setWinner(winPlayer);
        if (winPlayer && !finishedNotifiedRef.current) {
          finishedNotifiedRef.current = true;
          const won = winPlayer.id === session.localUid;
          if (won) {
            soundEngine.sfxWin();
            onPayout(prizePool);
          } else {
            soundEngine.sfxLose();
          }
          onFinishMatch({
            won,
            delta: won ? prizePool - entryFee : -entryFee,
            summary: won ? `1st place in ONU (${stake.label})` : `${winPlayer.name} won ONU`,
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

  const playerCount = players.length;
  const topCard = discardPile[discardPile.length - 1];
  const localPlayer = players[localSeatIdx] ?? players[0];
  const currentPlayer = players[turnIdx];
  const isMyTurn = turnIdx === localSeatIdx;

  const drawCardsFromPile = useCallback(
    (count: number, currentDraw: OnuCard[], currentDiscard: OnuCard[]) => {
      let pool = [...currentDraw];
      let disc = [...currentDiscard];
      const drawn: OnuCard[] = [];
      for (let i = 0; i < count; i++) {
        if (pool.length === 0) {
          if (disc.length <= 1) break;
          const top = disc[disc.length - 1];
          pool = shuffle(disc.slice(0, -1));
          disc = [top];
        }
        const card = pool.pop();
        if (card) drawn.push(card);
      }
      return { drawn, nextDraw: pool, nextDiscard: disc };
    },
    []
  );

  const applyPlayCard = useCallback(
    (playerIndex: number, card: OnuCard, chosenWildColor?: OnuColor) => {
      const nextPlayers = players.map((p) => ({ ...p, hand: [...p.hand] }));
      const actor = nextPlayers[playerIndex];
      actor.hand = actor.hand.filter((c) => c.id !== card.id);
      if (actor.hand.length > 1) actor.calledOnu = false;

      let nextDraw = [...drawPile];
      let nextDiscard = [...discardPile, card];
      let nextDir: 1 | -1 = direction;
      const nextColor: OnuColor = card.color === 'wild' ? chosenWildColor ?? 'red' : card.color;
      let msg = `${actor.name} played ${ONU_COLOR_STYLE[card.color].label} ${formatOnuValue(card.value)}`;

      if (actor.hand.length === 0) {
        setPlayers(nextPlayers);
        setDiscardPile(nextDiscard);
        setActiveColor(nextColor);
        setWinner(actor);
        const won = playerIndex === localSeatIdx;
        if (!finishedNotifiedRef.current) {
          finishedNotifiedRef.current = true;
          if (won) {
            soundEngine.sfxWin();
            onPayout(prizePool);
            msg = `ONU Victory! You won ${prizePool.toLocaleString()} coins!`;
          } else {
            soundEngine.sfxLose();
            msg = `${actor.name} cleared their hand first!`;
          }
          schedule(() => {
            onFinishMatch({
              won,
              delta: won ? prizePool - entryFee : -entryFee,
              summary: won ? `1st place in ONU (${stake.label})` : `${actor.name} won ONU`,
            });
          }, 450);
        }
        setStatusMsg(msg);
        pushOnlineState({
          players: nextPlayers,
          drawPile: nextDraw,
          discardPile: nextDiscard,
          activeColor: nextColor,
          turnIdx: playerIndex,
          direction: nextDir,
          statusMsg: msg,
          winnerId: actor.id,
        });
        return;
      }

      soundEngine.sfxCardSnap();

      let step = 1;
      if (card.value === 'reverse') {
        nextDir = direction === 1 ? -1 : 1;
        msg += ' — direction reversed!';
      } else if (card.value === 'skip') {
        step = 2;
        const skipped = nextPlayers[(playerIndex + nextDir + playerCount) % playerCount];
        msg += ` — ${skipped.name} skipped!`;
      } else if (card.value === 'draw2') {
        const victimIdx = (playerIndex + nextDir + playerCount) % playerCount;
        const res = drawCardsFromPile(2, nextDraw, nextDiscard);
        nextPlayers[victimIdx].hand.push(...res.drawn);
        nextPlayers[victimIdx].calledOnu = false;
        nextDraw = res.nextDraw;
        nextDiscard = res.nextDiscard;
        step = 2;
        msg += ` — ${nextPlayers[victimIdx].name} drew +2!`;
      } else if (card.value === 'wild4') {
        const victimIdx = (playerIndex + nextDir + playerCount) % playerCount;
        const res = drawCardsFromPile(4, nextDraw, nextDiscard);
        nextPlayers[victimIdx].hand.push(...res.drawn);
        nextPlayers[victimIdx].calledOnu = false;
        nextDraw = res.nextDraw;
        nextDiscard = res.nextDiscard;
        step = 2;
        msg = `${actor.name} played Wild +4 (${ONU_COLOR_STYLE[nextColor].label}) — ${nextPlayers[victimIdx].name} drew +4!`;
      } else if (card.value === 'wild') {
        msg = `${actor.name} changed color to ${ONU_COLOR_STYLE[nextColor].label}!`;
      }

      if (!actor.isHuman && actor.hand.length === 1) {
        actor.calledOnu = true;
        msg += ` — ${actor.name} shouted ONU!`;
      }

      // Check forgotten ONU penalty for any human player down to 1 card
      nextPlayers.forEach((p, idx) => {
        if (idx !== playerIndex && p.isHuman && p.hand.length === 1 && !p.calledOnu) {
          const pen = drawCardsFromPile(2, nextDraw, nextDiscard);
          p.hand.push(...pen.drawn);
          p.calledOnu = false;
          nextDraw = pen.nextDraw;
          nextDiscard = pen.nextDiscard;
          soundEngine.sfxPenalty();
          msg = `${p.name} forgot to call ONU! +2 penalty draw.`;
        }
      });

      const nextTurn = (playerIndex + step * nextDir + playerCount * 2) % playerCount;
      setPlayers(nextPlayers);
      setDrawPile(nextDraw);
      setDiscardPile(nextDiscard);
      setDirection(nextDir);
      setActiveColor(nextColor);
      setTurnIdx(nextTurn);
      setHasDrawnThisTurn(false);
      setStatusMsg(msg);
      pushOnlineState({
        players: nextPlayers,
        drawPile: nextDraw,
        discardPile: nextDiscard,
        activeColor: nextColor,
        turnIdx: nextTurn,
        direction: nextDir,
        statusMsg: msg,
        winnerId: null,
      });
    },
    [direction, discardPile, drawCardsFromPile, drawPile, entryFee, localSeatIdx, onFinishMatch, onPayout, playerCount, players, prizePool, pushOnlineState, schedule, stake.label]
  );

  // Bot turn runner (host-authoritative in online rooms)
  useEffect(() => {
    if (winner || !currentPlayer || currentPlayer.isHuman || !isHost) return;

    const id = schedule(() => {
      const choice = chooseBotOnuCard(currentPlayer.hand, topCard, activeColor, stake.botDifficulty);
      if (choice) {
        const wildCol = choice.color === 'wild' ? chooseMostCommonColor(currentPlayer.hand) : undefined;
        applyPlayCard(turnIdx, choice, wildCol);
      } else {
        const res = drawCardsFromPile(1, drawPile, discardPile);
        const drawnCard = res.drawn[0];
        soundEngine.sfxCardSnap();
        if (drawnCard && canPlayOnuCard(drawnCard, topCard, activeColor)) {
          const nextPlayers = players.map((p, idx) =>
            idx === turnIdx ? { ...p, hand: [...p.hand, drawnCard] } : { ...p, hand: [...p.hand] }
          );
          setPlayers(nextPlayers);
          setDrawPile(res.nextDraw);
          setDiscardPile(res.nextDiscard);
          const wildCol = drawnCard.color === 'wild' ? chooseMostCommonColor(nextPlayers[turnIdx].hand) : undefined;
          schedule(() => {
            applyPlayCard(turnIdx, drawnCard, wildCol);
          }, 420);
        } else {
          const nextPlayers = players.map((p, idx) =>
            idx === turnIdx && drawnCard ? { ...p, hand: [...p.hand, drawnCard], calledOnu: false } : p
          );
          const nextTurn = (turnIdx + direction + playerCount) % playerCount;
          const msg = `${currentPlayer.name} drew a card and passed.`;
          setPlayers(nextPlayers);
          setDrawPile(res.nextDraw);
          setDiscardPile(res.nextDiscard);
          setTurnIdx(nextTurn);
          setStatusMsg(msg);
          pushOnlineState({
            players: nextPlayers,
            drawPile: res.nextDraw,
            discardPile: res.nextDiscard,
            activeColor,
            turnIdx: nextTurn,
            direction,
            statusMsg: msg,
            winnerId: null,
          });
        }
      }
    }, 820);

    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnIdx, winner, isHost]);

  const handleLocalCardClick = (card: OnuCard) => {
    if (winner || !isMyTurn) return;
    if (!canPlayOnuCard(card, topCard, activeColor)) return;
    if (card.color === 'wild') {
      setWildPickerCard(card);
      return;
    }
    applyPlayCard(localSeatIdx, card);
  };

  const handleDrawCard = () => {
    if (winner || !isMyTurn || hasDrawnThisTurn) return;
    const res = drawCardsFromPile(1, drawPile, discardPile);
    const drawnCard = res.drawn[0];
    soundEngine.sfxCardSnap();
    const nextPlayers = players.map((p, idx) =>
      idx === localSeatIdx && drawnCard ? { ...p, hand: [...p.hand, drawnCard], calledOnu: false } : p
    );
    setPlayers(nextPlayers);
    setDrawPile(res.nextDraw);
    setDiscardPile(res.nextDiscard);
    setHasDrawnThisTurn(true);

    if (drawnCard && canPlayOnuCard(drawnCard, topCard, activeColor)) {
      setStatusMsg(`Drew ${ONU_COLOR_STYLE[drawnCard.color].label} ${formatOnuValue(drawnCard.value)} — play it or pass.`);
      pushOnlineState({
        players: nextPlayers,
        drawPile: res.nextDraw,
        discardPile: res.nextDiscard,
        activeColor,
        turnIdx,
        direction,
        statusMsg: `${localPlayer.name} drew a card.`,
        winnerId: null,
      });
    } else {
      const nextTurn = (turnIdx + direction + playerCount) % playerCount;
      setStatusMsg('No playable card drawn — passing turn...');
      schedule(() => {
        setHasDrawnThisTurn(false);
        setTurnIdx(nextTurn);
        pushOnlineState({
          players: nextPlayers,
          drawPile: res.nextDraw,
          discardPile: res.nextDiscard,
          activeColor,
          turnIdx: nextTurn,
          direction,
          statusMsg: `${localPlayer.name} drew and passed.`,
          winnerId: null,
        });
      }, 650);
    }
  };

  const handlePassAfterDraw = () => {
    if (winner || !isMyTurn || !hasDrawnThisTurn) return;
    const nextTurn = (turnIdx + direction + playerCount) % playerCount;
    setHasDrawnThisTurn(false);
    setTurnIdx(nextTurn);
    const msg = `${localPlayer.name} passed turn.`;
    setStatusMsg(msg);
    pushOnlineState({
      players,
      drawPile,
      discardPile,
      activeColor,
      turnIdx: nextTurn,
      direction,
      statusMsg: msg,
      winnerId: null,
    });
  };

  const handleCallOnu = () => {
    if (winner) return;
    soundEngine.sfxOnuAlert();
    const nextPlayers = players.map((p, idx) => (idx === localSeatIdx ? { ...p, calledOnu: true } : p));
    setPlayers(nextPlayers);
    const msg = `${localPlayer.name} shouted ONU!`;
    setStatusMsg(msg);
    pushOnlineState({
      players: nextPlayers,
      drawPile,
      discardPile,
      activeColor,
      turnIdx,
      direction,
      statusMsg: msg,
      winnerId: null,
    });
  };

  const handleRestart = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (!onChargeEntry(entryFee)) return;
    const fresh = createInitialOnuState(session.participants);
    finishedNotifiedRef.current = false;
    setPlayers(fresh.players);
    setDrawPile(fresh.drawPile);
    setDiscardPile(fresh.discardPile);
    setActiveColor(fresh.activeColor);
    setTurnIdx(0);
    setDirection(1);
    setHasDrawnThisTurn(false);
    setWildPickerCard(null);
    setWinner(null);
    setStatusMsg('Fresh deck dealt — first turn!');
    pushOnlineState({
      players: fresh.players,
      drawPile: fresh.drawPile,
      discardPile: fresh.discardPile,
      activeColor: fresh.activeColor,
      turnIdx: 0,
      direction: 1,
      statusMsg: 'Fresh deck dealt — first turn!',
      winnerId: null,
    });
  };

  const copyRoomCode = () => {
    navigator.clipboard?.writeText(session.roomCode).catch(() => {});
    setCopied(true);
    soundEngine.sfxClick();
    window.setTimeout(() => setCopied(false), 1800);
  };

  const opponents = players.map((p, idx) => ({ p, idx })).filter((item) => item.idx !== localSeatIdx);
  const canShoutOnu = !winner && (localPlayer.hand.length === 1 || localPlayer.hand.length === 2) && !localPlayer.calledOnu;

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col gap-3 px-3 py-4 sm:px-6">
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
            <h1 className="font-display text-base font-bold text-white leading-tight truncate">ONU</h1>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>{stake.label}</span>
              <span aria-hidden="true">·</span>
              <span>{isOnline ? 'Live Online' : 'Vs Bots'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-amber-300">Pool {prizePool.toLocaleString()}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={copyRoomCode}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B0F1A]/75 border border-[#1E293B] px-3 py-1.5 font-mono text-xs font-semibold text-[#FBBF24] transition hover:border-[#FBBF24]/50 whitespace-nowrap shrink-0"
          >
            <span>{session.roomCode}</span>
            {copied ? <Check className="h-3.5 w-3.5 text-[#14B8A6]" /> : <Copy className="h-3.5 w-3.5 text-slate-400" />}
          </button>
          {!socialOpen && (
            <button
              onClick={onOpenSocial}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1]/20 border border-[#6366F1]/35 px-3 py-1.5 text-xs font-semibold text-[#A5B4FC] transition hover:bg-[#6366F1]/30 whitespace-nowrap shrink-0"
            >
              <Users className="h-3.5 w-3.5" />
              <span>ChaarYaar Room</span>
            </button>
          )}
        </div>
      </div>

      <div className="relative flex flex-1 flex-col justify-between gap-4 rounded-2xl border border-violet-500/20 bg-[radial-gradient(ellipse_at_center,_#1d1736_0%,_#111320_65%,_#0b0d14_100%)] p-4 shadow-2xl sm:p-6">
        <div className={`grid gap-2 sm:gap-4 ${opponents.length <= 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {opponents.map(({ p: opp, idx: oppIdx }) => {
            const active = turnIdx === oppIdx && !winner;
            return (
              <div
                key={opp.id}
                className={`flex flex-col items-center gap-2 rounded-xl px-2 py-3 text-center transition ${
                  active ? 'bg-white/10 ring-2 ring-amber-400/70' : 'bg-white/[0.04]'
                }`}
              >
                <AvatarView avatarId={opp.avatarId} name={opp.name} size="sm" speaking={active} />
                <div className="min-w-0 w-full">
                  <div className="truncate text-xs font-semibold text-white sm:text-sm">{opp.name}</div>
                  <div className="flex items-center justify-center gap-1 font-mono text-[11px] text-slate-400 tabular-nums">
                    <Layers className="h-3 w-3" />
                    <span>{opp.hand.length} cards</span>
                    {opp.hand.length === 1 && <span className="font-bold text-amber-300">· ONU!</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="my-auto flex flex-col items-center gap-4 py-2">
          <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-10">
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={handleDrawCard}
                disabled={!isMyTurn || hasDrawnThisTurn || Boolean(winner)}
                className={`relative flex h-32 w-22 flex-col items-center justify-center rounded-xl border-2 bg-gradient-to-br from-slate-800 via-slate-900 to-violet-950 shadow-xl transition sm:h-36 sm:w-24 ${
                  isMyTurn && !hasDrawnThisTurn && !winner
                    ? 'cursor-pointer border-amber-400/80 hover:-translate-y-1 hover:shadow-amber-500/25'
                    : 'border-white/15 opacity-70 cursor-not-allowed'
                }`}
              >
                <span className="font-display text-lg font-extrabold tracking-widest text-amber-300">ONU</span>
                <span className="mt-1 font-mono text-xs text-slate-300 tabular-nums">{drawPile.length}</span>
              </button>
              <span className="text-xs text-slate-400">Draw Pile</span>
            </div>

            <div className="flex flex-col items-center gap-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/5 ring-1 ring-white/15">
                {direction === 1 ? <RotateCw className="h-6 w-6 text-violet-300" /> : <RotateCcw className="h-6 w-6 text-violet-300" />}
              </div>
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <span className="h-3 w-3 rounded-full ring-1 ring-white/40" style={{ backgroundColor: ONU_COLOR_STYLE[activeColor].hex }} />
                <span className={ONU_COLOR_STYLE[activeColor].text}>{ONU_COLOR_STYLE[activeColor].label}</span>
              </div>
              <span className="text-[11px] text-slate-500">{direction === 1 ? 'Clockwise' : 'Reversed'}</span>
            </div>

            <div className="flex flex-col items-center gap-2">
              {topCard && <OnuCardFace card={topCard} size="lg" />}
              <span className="text-xs text-slate-400">Discard</span>
            </div>
          </div>

          <div className="max-w-lg rounded-xl bg-slate-950/60 px-4 py-2 text-center text-sm font-medium text-slate-100 ring-1 ring-white/10">
            {statusMsg}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <AvatarView avatarId={localPlayer.avatarId} name={localPlayer.name} size="xs" speaking={isMyTurn && !winner} />
              <span className="text-sm font-semibold text-white">Your Hand</span>
              <span className="font-mono text-xs text-slate-400 tabular-nums">({localPlayer.hand.length})</span>
              {localPlayer.calledOnu && <span className="text-xs font-bold text-emerald-400">· ONU called</span>}
            </div>
            <div className="flex items-center gap-2">
              {hasDrawnThisTurn && isMyTurn && (
                <button
                  onClick={handlePassAfterDraw}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-slate-100 transition hover:bg-white/20"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Pass Turn</span>
                </button>
              )}
              <button
                onClick={handleCallOnu}
                disabled={!canShoutOnu}
                className={`rounded-xl px-4 py-2 font-display text-sm font-extrabold tracking-wide transition whitespace-nowrap ${
                  canShoutOnu ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/35 hover:bg-amber-400 animate-pulse' : 'bg-white/5 text-slate-500 cursor-not-allowed'
                }`}
              >
                ONU!
              </button>
            </div>
          </div>

          <div className="flex items-end gap-2 overflow-x-auto pb-2 pt-4 px-1">
            {localPlayer.hand.map((card) => {
              const isValid = isMyTurn && !winner && canPlayOnuCard(card, topCard, activeColor);
              return (
                <OnuCardFace
                  key={card.id}
                  card={card}
                  playable={isValid}
                  dimmed={isMyTurn && !isValid}
                  onClick={() => handleLocalCardClick(card)}
                />
              );
            })}
          </div>
        </div>
      </div>

      {wildPickerCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xs rounded-2xl glass-card p-5 text-center animate-pop-in">
            <h2 className="font-display text-lg font-bold text-white">Choose Next Color</h2>
            <p className="mt-1 text-xs text-slate-400">
              Playing {wildPickerCard.value === 'wild4' ? 'Wild Draw +4' : 'Wild Card'}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {ONU_COLORS.map((col) => (
                <button
                  key={col}
                  onClick={() => {
                    const card = wildPickerCard;
                    setWildPickerCard(null);
                    applyPlayCard(localSeatIdx, card, col);
                  }}
                  className="flex h-16 items-center justify-center rounded-xl font-display text-sm font-bold text-white shadow-lg transition hover:scale-[1.03]"
                  style={{ backgroundColor: ONU_COLOR_STYLE[col].hex }}
                >
                  {ONU_COLOR_STYLE[col].label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {winner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl glass-card p-6 text-center shadow-2xl animate-pop-in">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
              <Trophy className="h-8 w-8" />
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              {winner.id === localPlayer.id ? 'ONU Victory!' : `${winner.name} Wins`}
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">
              {winner.id === localPlayer.id
                ? `You emptied your hand and claimed ${prizePool.toLocaleString()} coins.`
                : `${winner.name} cleared their hand first.`}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-white/5 py-2.5 font-mono text-sm font-semibold">
              <Coins className="h-4 w-4 text-amber-400" />
              <span className={winner.id === localPlayer.id ? 'text-emerald-400' : 'text-rose-400'}>
                {winner.id === localPlayer.id ? `+${(prizePool - entryFee).toLocaleString()}` : `-${entryFee.toLocaleString()}`} net coins
              </span>
            </div>
            <div className="mt-5 flex gap-2.5">
              <button onClick={onExit} className="flex-1 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15">
                Lobby
              </button>
              {isHost && (
                <button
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
