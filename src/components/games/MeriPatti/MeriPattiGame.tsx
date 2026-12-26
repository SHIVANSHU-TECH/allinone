import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Coins,
  Copy,
  Eye,
  Flag,
  Handshake,
  RotateCcw,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { STAKE_TIERS, type ActiveRoomSession } from '../../../types/game';
import { soundEngine } from '../../../services/soundService';
import {
  readAllPrivateHands,
  subscribeGameState,
  subscribePrivateHand,
  writeGameState,
  writePrivateHand,
} from '../../../services/roomService';
import { AvatarView } from '../../ui/AvatarView';
import {
  SUIT_META,
  buildStandardDeck,
  compareHands,
  decideBotAction,
  evaluateHand,
  formatRank,
  getCallAmount,
  type MeriPlayer,
  type PlayingCard,
} from './meriPattiEngine';

interface MeriPublicPlayer {
  id: string;
  name: string;
  avatarId: string;
  isHuman: boolean;
  isSeen: boolean;
  isPacked: boolean;
  totalContributed: number;
  lastAction: string;
  revealed: boolean;
}

interface MeriSyncedState {
  players: MeriPublicPlayer[];
  pot: number;
  currentStake: number;
  turnIdx: number;
  roundOver: boolean;
  showdownOpen: boolean;
  winnerId: string | null;
  winnerHandName: string | null;
  statusMsg: string;
  sideshowNotice: string | null;
  revision: number;
}

interface MeriPattiGameProps {
  session: ActiveRoomSession;
  playerCoins: number;
  onExit: () => void;
  onFinishMatch: (result: { won: boolean; delta: number; summary: string }) => void;
  onOpenSocial: () => void;
  onChargeEntry: (amount: number) => boolean;
  onPayout: (amount: number) => void;
  onOfferAd: () => void;
  socialOpen: boolean;
}

function CardView({ card, faceUp, size = 'md' }: { card?: PlayingCard; faceUp: boolean; size?: 'sm' | 'md' }) {
  const dims = size === 'sm' ? 'h-16 w-11 sm:h-18 sm:w-12' : 'h-26 w-18 sm:h-30 sm:w-21';

  if (!faceUp || !card) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-lg border-2 border-amber-400/45 bg-gradient-to-br from-slate-800 via-emerald-950 to-slate-900 shadow-lg ${dims}`}
      >
        <div className="flex h-[82%] w-[78%] items-center justify-center rounded border border-amber-400/25">
          <Sparkles className="h-4 w-4 text-amber-400/60" />
        </div>
      </div>
    );
  }

  const meta = SUIT_META[card.suit];
  const textColor = meta.isRed ? 'text-rose-600' : 'text-slate-900';

  return (
    <div
      className={`relative flex shrink-0 flex-col justify-between rounded-lg border border-slate-300 bg-gradient-to-br from-white via-amber-50/40 to-slate-100 p-1.5 shadow-lg animate-card-enter ${dims} ${textColor}`}
    >
      <div className="flex flex-col items-start leading-none">
        <span className={`font-display font-bold ${size === 'sm' ? 'text-xs' : 'text-sm sm:text-base'}`}>
          {formatRank(card.rank)}
        </span>
        <span className={size === 'sm' ? 'text-[10px]' : 'text-xs'}>{meta.symbol}</span>
      </div>
      <div className={`self-center leading-none ${size === 'sm' ? 'text-xl' : 'text-2xl sm:text-3xl'}`}>
        {meta.symbol}
      </div>
      <div className="flex flex-col items-start leading-none rotate-180">
        <span className={`font-display font-bold ${size === 'sm' ? 'text-xs' : 'text-sm sm:text-base'}`}>
          {formatRank(card.rank)}
        </span>
      </div>
    </div>
  );
}

function dealFreshHand(participants: ActiveRoomSession['participants'], boot: number): MeriPlayer[] {
  const deck = buildStandardDeck();
  return participants.slice(0, 4).map((p) => ({
    id: p.id,
    name: p.name,
    avatarId: p.avatarId,
    isHuman: p.isHuman,
    cards: deck.splice(0, 3),
    isSeen: false,
    isPacked: false,
    totalContributed: boot,
    lastAction: `Boot ${boot}`,
    revealed: false,
  }));
}

function stripCards(list: MeriPlayer[]): MeriPublicPlayer[] {
  return list.map(({ cards: _unused, ...pub }) => pub);
}

export function MeriPattiGame({
  session,
  playerCoins,
  onExit,
  onFinishMatch,
  onOpenSocial,
  onChargeEntry,
  onPayout,
  onOfferAd,
  socialOpen,
}: MeriPattiGameProps) {
  const stake = STAKE_TIERS[session.stakeTier];
  const boot = stake.meriPattiBoot;
  const maxChaal = stake.meriPattiMaxChaal;

  const isOnline = Boolean(session.isOnline && session.roomId);
  const isHost = !isOnline || session.hostUid === session.localUid;
  const localSeatIdx = Math.max(
    0,
    session.participants.findIndex((p) => (isOnline ? p.id === session.localUid : p.isHuman))
  );

  const [players, setPlayers] = useState<MeriPlayer[]>(() => dealFreshHand(session.participants, boot));
  const [pot, setPot] = useState<number>(() => boot * Math.min(4, session.participants.length));
  const [currentStake, setCurrentStake] = useState<number>(boot);
  const [turnIdx, setTurnIdx] = useState<number>(0);
  const [roundOver, setRoundOver] = useState<boolean>(false);
  const [winnerInfo, setWinnerInfo] = useState<{ player: MeriPlayer; handName: string; potWon: number } | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>(`Boot collected (${boot} each). Play Blind or See your cards!`);
  const [sideshowNotice, setSideshowNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const timersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);
  const chargedBootRef = useRef(false);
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
    (snapshot: Omit<MeriSyncedState, 'revision'>) => {
      if (!isOnline || !session.roomId) return;
      revisionRef.current += 1;
      void writeGameState<MeriSyncedState>(session.roomId, {
        ...snapshot,
        revision: revisionRef.current,
      });
    },
    [isOnline, session.roomId]
  );

  // Offline boot charge (online rooms charge atomically on create/join)
  useEffect(() => {
    mountedRef.current = true;
    if (!isOnline && !chargedBootRef.current) {
      chargedBootRef.current = true;
      onChargeEntry(boot);
    }
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Online sync: Host deals secret hands to `/rooms/{roomId}/privateHands/{uid}`
  useEffect(() => {
    if (!isOnline || !session.roomId) return;
    const roomId = session.roomId;

    if (isHost) {
      const dealt = dealFreshHand(session.participants, boot);
      setPlayers(dealt);
      dealt.forEach((p) => {
        void writePrivateHand(roomId, p.id, p.cards);
      });
      pushOnlineState({
        players: stripCards(dealt),
        pot: boot * dealt.length,
        currentStake: boot,
        turnIdx: 0,
        roundOver: false,
        showdownOpen: false,
        winnerId: null,
        winnerHandName: null,
        statusMsg: `Boot collected (${boot} each). Play Blind or See your cards!`,
        sideshowNotice: null,
      });
    }

    // Subscribe to own private 3-card hand
    const myUid = session.localUid ?? '';
    const unsubHand = myUid
      ? subscribePrivateHand<PlayingCard[]>(roomId, myUid, (cards) => {
          if (!Array.isArray(cards) || cards.length !== 3) return;
          setPlayers((prev) =>
            prev.map((p) => (p.id === myUid ? { ...p, cards } : p))
          );
        })
      : () => {};

    // Subscribe to public betting state (secret cards stay hidden until showdownOpen === true)
    const unsubState = subscribeGameState<MeriSyncedState>(roomId, (remote) => {
      if (!remote || !Array.isArray(remote.players)) return;
      if (remote.revision <= revisionRef.current) return;
      revisionRef.current = remote.revision;

      setPlayers((prev) =>
        remote.players.map((pub) => {
          const existing = prev.find((p) => p.id === pub.id);
          return {
            ...pub,
            cards: existing?.cards ?? [],
          };
        })
      );
      setPot(remote.pot);
      setCurrentStake(remote.currentStake);
      setTurnIdx(remote.turnIdx);
      setRoundOver(remote.roundOver);
      setStatusMsg(remote.statusMsg);
      setSideshowNotice(remote.sideshowNotice);

      if (remote.showdownOpen && remote.roundOver) {
        void readAllPrivateHands<PlayingCard[]>(roomId).then((allHands) => {
          setPlayers((prev) =>
            prev.map((p) => ({
              ...p,
              cards: allHands[p.id] ?? p.cards,
              revealed: !p.isPacked,
            }))
          );
        });
      }

      if (remote.winnerId && remote.roundOver) {
        const winPub = remote.players.find((p) => p.id === remote.winnerId);
        if (winPub) {
          setWinnerInfo({
            player: { ...winPub, cards: [] },
            handName: remote.winnerHandName ?? 'Winning Hand',
            potWon: remote.pot,
          });
          if (!finishedNotifiedRef.current) {
            finishedNotifiedRef.current = true;
            const won = winPub.id === session.localUid;
            const myContrib = remote.players.find((p) => p.id === session.localUid)?.totalContributed ?? boot;
            if (won) {
              soundEngine.sfxWin();
              onPayout(remote.pot);
            } else {
              soundEngine.sfxLose();
            }
            onFinishMatch({
              won,
              delta: won ? remote.pot - myContrib : -myContrib,
              summary: won ? `Won Meri Patti pot with ${remote.winnerHandName}` : `${winPub.name} won Meri Patti`,
            });
          }
        }
      } else {
        setWinnerInfo(null);
        finishedNotifiedRef.current = false;
      }
    });

    return () => {
      unsubHand();
      unsubState();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline, session.roomId]);

  const playerCount = players.length;
  const activePlayers = players.filter((p) => !p.isPacked);
  const currentPlayer = players[turnIdx];
  const localPlayer = players[localSeatIdx] ?? players[0];
  const isMyTurn = turnIdx === localSeatIdx;

  const findNextActive = (list: MeriPlayer[], fromIdx: number): number => {
    for (let step = 1; step <= list.length; step++) {
      const idx = (fromIdx + step) % list.length;
      if (!list[idx].isPacked) return idx;
    }
    return fromIdx;
  };

  const findPrevActive = (list: MeriPlayer[], fromIdx: number): number | null => {
    for (let step = 1; step < list.length; step++) {
      const idx = (fromIdx - step + list.length) % list.length;
      if (!list[idx].isPacked && idx !== fromIdx) return idx;
    }
    return null;
  };

  const concludeShowdown = useCallback(
    async (list: MeriPlayer[], totalPot: number, reason: string) => {
      // Open showdown in RTDB BEFORE reading privateHands so database.rules.json
      // permits all room participants (not just the owner) to read opponents' cards.
      let fullList = list;
      if (isOnline && session.roomId) {
        revisionRef.current += 1;
        await writeGameState<MeriSyncedState>(session.roomId, {
          players: stripCards(list.map((p) => ({ ...p, revealed: !p.isPacked }))),
          pot: totalPot,
          currentStake,
          turnIdx,
          roundOver: true,
          showdownOpen: true,
          winnerId: null,
          winnerHandName: null,
          statusMsg: `${reason} Revealing hands...`,
          sideshowNotice: null,
          revision: revisionRef.current,
        }).catch(() => {});

        const allHands = await readAllPrivateHands<PlayingCard[]>(session.roomId);
        fullList = list.map((p) => ({
          ...p,
          cards: allHands[p.id] ?? p.cards,
        }));
      }

      const remaining = fullList.filter((p) => !p.isPacked);
      let best = remaining[0];
      for (let i = 1; i < remaining.length; i++) {
        if (compareHands(remaining[i].cards, best.cards) > 0) {
          best = remaining[i];
        }
      }
      const handEval = best.cards.length === 3 ? evaluateHand(best.cards) : { name: 'Last Player Standing' };
      const handName = remaining.length === 1 ? 'Last Player Standing' : handEval.name;
      const revealedList = fullList.map((p) => ({ ...p, revealed: !p.isPacked }));
      setPlayers(revealedList);
      setRoundOver(true);
      setWinnerInfo({ player: best, handName, potWon: totalPot });
      const msg = `${reason} ${best.name} wins ${totalPot.toLocaleString()} coins!`;
      setStatusMsg(msg);

      pushOnlineState({
        players: stripCards(revealedList),
        pot: totalPot,
        currentStake,
        turnIdx,
        roundOver: true,
        showdownOpen: true,
        winnerId: best.id,
        winnerHandName: handName,
        statusMsg: msg,
        sideshowNotice: null,
      });

      const won = best.id === localPlayer.id;
      const myContrib = localPlayer.totalContributed;
      if (!finishedNotifiedRef.current) {
        finishedNotifiedRef.current = true;
        if (won) {
          soundEngine.sfxWin();
          onPayout(totalPot);
        } else {
          soundEngine.sfxLose();
        }
        schedule(() => {
          onFinishMatch({
            won,
            delta: won ? totalPot - myContrib : -myContrib,
            summary: won
              ? `Won Meri Patti pot with ${handName}`
              : `${best.name} won with ${handName}`,
          });
        }, 450);
      }
    },
    [currentStake, isOnline, localPlayer.id, localPlayer.totalContributed, onFinishMatch, onPayout, pushOnlineState, schedule, session.roomId, turnIdx]
  );

  const performPlayerAction = useCallback(
    (idx: number, action: 'pack' | 'call' | 'raise' | 'show') => {
      const actor = players[idx];
      if (!actor || actor.isPacked || roundOver) return;

      const nextList = players.map((p) => ({ ...p }));
      let nextPot = pot;
      let nextStake = currentStake;
      let msg = '';

      if (action === 'pack') {
        nextList[idx].isPacked = true;
        nextList[idx].lastAction = 'Packed';
        msg = `${actor.name} packed (folded).`;
        soundEngine.sfxCardSnap();

        const alive = nextList.filter((p) => !p.isPacked);
        if (alive.length === 1) {
          void concludeShowdown(nextList, nextPot, 'Everyone else packed!');
          return;
        }
      } else if (action === 'call' || action === 'show') {
        const pay = getCallAmount(nextStake, actor.isSeen);
        if (idx === localSeatIdx && playerCoins < pay) {
          onOfferAd();
          return;
        }
        if (idx === localSeatIdx) onChargeEntry(pay);
        nextList[idx].totalContributed += pay;
        nextPot += pay;
        nextList[idx].lastAction = action === 'show' ? `Show (${pay})` : actor.isSeen ? `Chaal ${pay}` : `Blind ${pay}`;
        soundEngine.sfxChip();

        if (action === 'show') {
          void concludeShowdown(nextList, nextPot, `${actor.name} called Showdown!`);
          return;
        }
        msg = `${actor.name} played ${actor.isSeen ? 'Chaal' : 'Blind'} (${pay} coins).`;
      } else if (action === 'raise') {
        const raisedBase = Math.min(maxChaal / 2, nextStake * 2);
        const pay = getCallAmount(raisedBase, actor.isSeen);
        if (idx === localSeatIdx && playerCoins < pay) {
          onOfferAd();
          return;
        }
        if (idx === localSeatIdx) onChargeEntry(pay);
        nextStake = raisedBase;
        nextList[idx].totalContributed += pay;
        nextPot += pay;
        nextList[idx].lastAction = `Raise ${pay}`;
        soundEngine.sfxChip();
        msg = `${actor.name} raised the bet to ${pay} coins!`;
      }

      const nextTurn = findNextActive(nextList, idx);
      setPlayers(nextList);
      setPot(nextPot);
      setCurrentStake(nextStake);
      setStatusMsg(msg);
      setTurnIdx(nextTurn);
      pushOnlineState({
        players: stripCards(nextList),
        pot: nextPot,
        currentStake: nextStake,
        turnIdx: nextTurn,
        roundOver: false,
        showdownOpen: false,
        winnerId: null,
        winnerHandName: null,
        statusMsg: msg,
        sideshowNotice: null,
      });
    },
    [concludeShowdown, currentStake, localSeatIdx, maxChaal, onChargeEntry, onOfferAd, playerCoins, players, pot, pushOnlineState, roundOver]
  );

  // Bot automation (host-authoritative in online rooms)
  useEffect(() => {
    if (roundOver || !currentPlayer || currentPlayer.isHuman || currentPlayer.isPacked || !isHost) return;
    const id = schedule(() => {
      const action = decideBotAction(currentPlayer, currentStake, maxChaal, activePlayers.length, stake.botDifficulty);
      if (action === 'see') {
        const nextList = players.map((p, i) => (i === turnIdx ? { ...p, isSeen: true, lastAction: 'Seen' } : p));
        setPlayers(nextList);
        setStatusMsg(`${currentPlayer.name} looked at their cards (Seen).`);
        soundEngine.sfxCardSnap();
        schedule(() => {
          const followUp = decideBotAction(
            { ...currentPlayer, isSeen: true },
            currentStake,
            maxChaal,
            activePlayers.length,
            stake.botDifficulty
          );
          performPlayerAction(turnIdx, followUp === 'see' ? 'call' : followUp);
        }, 550);
      } else {
        performPlayerAction(turnIdx, action);
      }
    }, 900);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnIdx, roundOver, isHost]);

  const handleSeeCards = () => {
    if (roundOver || localPlayer.isSeen) return;
    soundEngine.sfxCardSnap();
    const nextList = players.map((p, i) => (i === localSeatIdx ? { ...p, isSeen: true, lastAction: 'Seen' } : p));
    setPlayers(nextList);
    const handText = localPlayer.cards.length === 3 ? evaluateHand(localPlayer.cards).name : 'Ready';
    setStatusMsg(`You are now Seen — your hand: ${handText}`);
    pushOnlineState({
      players: stripCards(nextList),
      pot,
      currentStake,
      turnIdx,
      roundOver: false,
      showdownOpen: false,
      winnerId: null,
      winnerHandName: null,
      statusMsg: `${localPlayer.name} is now Seen.`,
      sideshowNotice: null,
    });
  };

  const handleRequestSideshow = async () => {
    if (roundOver || !isMyTurn || !localPlayer.isSeen || activePlayers.length < 3) return;
    const prevIdx = findPrevActive(players, localSeatIdx);
    if (prevIdx === null) return;
    const prevOpponent = players[prevIdx];
    const pay = getCallAmount(currentStake, true);
    if (playerCoins < pay) {
      onOfferAd();
      return;
    }

    onChargeEntry(pay);
    const nextPot = pot + pay;
    const nextList = players.map((p, i) =>
      i === localSeatIdx ? { ...p, totalContributed: p.totalContributed + pay, lastAction: `Sideshow (${pay})` } : { ...p }
    );
    soundEngine.sfxChip();

    const accepted = prevOpponent.isSeen && Math.random() < 0.72;
    if (!accepted) {
      const notice = `${prevOpponent.name} declined the sideshow (or is Blind). Play continues!`;
      const nextTurn = findNextActive(nextList, localSeatIdx);
      setSideshowNotice(notice);
      setPlayers(nextList);
      setPot(nextPot);
      setTurnIdx(nextTurn);
      pushOnlineState({
        players: stripCards(nextList),
        pot: nextPot,
        currentStake,
        turnIdx: nextTurn,
        roundOver: false,
        showdownOpen: false,
        winnerId: null,
        winnerHandName: null,
        statusMsg: `${localPlayer.name} requested a sideshow.`,
        sideshowNotice: notice,
      });
      schedule(() => setSideshowNotice(null), 2600);
      return;
    }

    let oppCards = prevOpponent.cards;
    if (isOnline && session.roomId && oppCards.length < 3) {
      const allHands = await readAllPrivateHands<PlayingCard[]>(session.roomId);
      oppCards = allHands[prevOpponent.id] ?? oppCards;
    }

    const cmp = compareHands(localPlayer.cards, oppCards);
    const loserIdx = cmp >= 0 ? prevIdx : localSeatIdx;
    const winnerName = cmp >= 0 ? localPlayer.name : prevOpponent.name;
    nextList[loserIdx].isPacked = true;
    nextList[loserIdx].lastAction = 'Lost Sideshow';
    const notice = `Sideshow! ${evaluateHand(localPlayer.cards).name} vs ${prevOpponent.name}'s ${oppCards.length === 3 ? evaluateHand(oppCards).name : 'hand'} — ${winnerName} stays in!`;
    setSideshowNotice(notice);
    soundEngine.sfxOnuAlert();

    const alive = nextList.filter((p) => !p.isPacked);
    if (alive.length === 1) {
      void concludeShowdown(nextList, nextPot, 'Sideshow decided the winner!');
    } else {
      const nextTurn = findNextActive(nextList, localSeatIdx);
      setPlayers(nextList);
      setPot(nextPot);
      setTurnIdx(nextTurn);
      pushOnlineState({
        players: stripCards(nextList),
        pot: nextPot,
        currentStake,
        turnIdx: nextTurn,
        roundOver: false,
        showdownOpen: false,
        winnerId: null,
        winnerHandName: null,
        statusMsg: notice,
        sideshowNotice: notice,
      });
    }
    schedule(() => setSideshowNotice(null), 3200);
  };

  const handleNewRound = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (playerCoins < boot) {
      onOfferAd();
      return;
    }
    onChargeEntry(boot);
    const fresh = dealFreshHand(session.participants, boot);
    finishedNotifiedRef.current = false;
    setPlayers(fresh);
    setPot(boot * fresh.length);
    setCurrentStake(boot);
    setTurnIdx(0);
    setRoundOver(false);
    setWinnerInfo(null);
    setSideshowNotice(null);
    setStatusMsg(`New hand dealt! Boot ${boot} collected. Play Blind or See cards.`);

    if (isOnline && session.roomId) {
      fresh.forEach((p) => {
        void writePrivateHand(session.roomId!, p.id, p.cards);
      });
      pushOnlineState({
        players: stripCards(fresh),
        pot: boot * fresh.length,
        currentStake: boot,
        turnIdx: 0,
        roundOver: false,
        showdownOpen: false,
        winnerId: null,
        winnerHandName: null,
        statusMsg: `New hand dealt! Boot ${boot} collected.`,
        sideshowNotice: null,
      });
    }
  };

  const copyRoomCode = () => {
    navigator.clipboard?.writeText(session.roomCode).catch(() => {});
    setCopied(true);
    soundEngine.sfxClick();
    window.setTimeout(() => setCopied(false), 1800);
  };

  const opponents = players.map((p, idx) => ({ p, idx })).filter((item) => item.idx !== localSeatIdx);
  const humanCallAmt = getCallAmount(currentStake, localPlayer.isSeen);
  const humanRaiseBase = Math.min(maxChaal / 2, currentStake * 2);
  const humanRaiseAmt = getCallAmount(humanRaiseBase, localPlayer.isSeen);
  const canRaise = currentStake * 2 <= maxChaal / 2;
  const canShow = activePlayers.length === 2;
  const canSideshow = localPlayer.isSeen && activePlayers.length >= 3;
  const humanEval =
    (localPlayer.isSeen || roundOver) && localPlayer.cards.length === 3
      ? evaluateHand(localPlayer.cards)
      : null;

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
            <h1 className="font-display text-base font-bold text-white leading-tight truncate">Meri Patti</h1>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>{stake.label}</span>
              <span aria-hidden="true">·</span>
              <span>{isOnline ? 'Live Online' : 'Vs Bots'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-emerald-300">Boot {boot}</span>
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

      <div className="relative flex flex-1 flex-col justify-between gap-4 rounded-2xl border-2 border-amber-500/25 bg-[radial-gradient(ellipse_at_center,_#0f5132_0%,_#093220_58%,_#081410_100%)] p-4 shadow-2xl sm:p-6">
        <div className={`grid gap-2 sm:gap-4 ${opponents.length <= 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {opponents.map(({ p: opp, idx: seatIdx }) => {
            const active = turnIdx === seatIdx && !roundOver;
            const isWin = winnerInfo?.player.id === opp.id;
            const showCards = roundOver && (opp.revealed || !opp.isPacked) && opp.cards.length === 3;
            return (
              <div
                key={opp.id}
                className={`flex flex-col items-center gap-2 rounded-2xl p-2.5 sm:p-3 transition ${
                  isWin
                    ? 'bg-amber-500/20 ring-2 ring-amber-400'
                    : active
                    ? 'bg-black/35 ring-2 ring-emerald-400'
                    : 'bg-black/25'
                } ${opp.isPacked ? 'opacity-50' : ''}`}
              >
                <div className="flex items-center gap-2">
                  <AvatarView avatarId={opp.avatarId} name={opp.name} size="sm" speaking={active} />
                  <div className="hidden sm:block text-left min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{opp.name}</div>
                    <div className="text-[11px] text-amber-200/90 truncate">
                      {opp.isPacked ? 'Packed' : opp.isSeen ? 'Seen' : 'Blind'}
                    </div>
                  </div>
                </div>
                <div className="sm:hidden text-xs font-semibold text-white truncate max-w-full">{opp.name}</div>

                <div className="flex items-center -space-x-4 sm:-space-x-3 pt-1">
                  {[0, 1, 2].map((ci) => (
                    <CardView key={ci} card={opp.cards[ci]} faceUp={showCards} size="sm" />
                  ))}
                </div>

                <div className="font-mono text-[10px] sm:text-[11px] text-emerald-100/90 truncate max-w-full">
                  {isWin && winnerInfo ? winnerInfo.handName : opp.lastAction}
                </div>
              </div>
            );
          })}
        </div>

        <div className="my-auto flex flex-col items-center gap-3 py-2 text-center">
          <div className="flex flex-col items-center rounded-2xl border border-amber-400/35 bg-black/45 px-7 py-3.5 shadow-xl backdrop-blur-sm">
            <span className="text-[11px] font-medium tracking-wide text-amber-200/80">Total Pot</span>
            <div className="mt-0.5 flex items-center gap-2 font-mono text-2xl sm:text-3xl font-extrabold text-amber-400 tabular-nums">
              <Coins className="h-6 w-6 text-amber-400" />
              <span>{pot.toLocaleString()}</span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs text-slate-300 font-mono tabular-nums">
              <span>Blind: {currentStake}</span>
              <span aria-hidden="true">·</span>
              <span>Seen: {currentStake * 2}</span>
            </div>
          </div>

          <div className="max-w-lg rounded-xl bg-black/45 px-4 py-2 text-sm font-medium text-emerald-50 ring-1 ring-white/10">
            {statusMsg}
          </div>

          {sideshowNotice && (
            <div className="max-w-md rounded-xl bg-violet-950/90 px-4 py-2 text-xs font-semibold text-violet-100 ring-1 ring-violet-400/50 animate-pop-in">
              {sideshowNotice}
            </div>
          )}
        </div>

        <div className="flex flex-col items-center gap-4 rounded-2xl bg-black/35 p-4 ring-1 ring-white/10">
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AvatarView avatarId={localPlayer.avatarId} name={localPlayer.name} size="sm" speaking={isMyTurn && !roundOver} />
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <span>{localPlayer.name}</span>
                  <span className="text-xs font-medium text-amber-300">
                    {localPlayer.isPacked ? 'Packed' : localPlayer.isSeen ? 'Seen' : 'Blind'}
                  </span>
                </div>
                <div className="text-xs text-emerald-200/80">
                  {humanEval ? humanEval.name : 'Tap See Cards to reveal your private hand'}
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono tabular-nums">In pot: {localPlayer.totalContributed}</span>
                </div>
              </div>
            </div>

            {!localPlayer.isSeen && !roundOver && !localPlayer.isPacked && (
              <button
                onClick={handleSeeCards}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-4 py-2 text-xs font-bold text-emerald-200 ring-1 ring-emerald-400/40 transition hover:bg-emerald-500/30"
              >
                <Eye className="h-4 w-4" />
                <span>See Cards</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-center gap-3 sm:gap-4">
            {[0, 1, 2].map((ci) => (
              <CardView key={ci} card={localPlayer.cards[ci]} faceUp={localPlayer.isSeen || roundOver} size="md" />
            ))}
          </div>

          {!roundOver && (
            <div className="flex w-full flex-wrap items-center justify-center gap-2">
              <button
                onClick={() => performPlayerAction(localSeatIdx, 'pack')}
                disabled={!isMyTurn || localPlayer.isPacked}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-4 py-2.5 text-xs sm:text-sm font-semibold text-rose-200 ring-1 ring-rose-400/30 transition hover:bg-rose-500/30 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Flag className="h-4 w-4" />
                <span>Pack</span>
              </button>

              <button
                onClick={() => performPlayerAction(localSeatIdx, 'call')}
                disabled={!isMyTurn || localPlayer.isPacked}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/25 transition hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Coins className="h-4 w-4" />
                <span>{localPlayer.isSeen ? 'Chaal' : 'Blind'} ({humanCallAmt})</span>
              </button>

              {canRaise && (
                <button
                  onClick={() => performPlayerAction(localSeatIdx, 'raise')}
                  disabled={!isMyTurn || localPlayer.isPacked}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-500/25 px-4 py-2.5 text-xs sm:text-sm font-semibold text-violet-100 ring-1 ring-violet-400/40 transition hover:bg-violet-500/35 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <ArrowUpRight className="h-4 w-4" />
                  <span>Raise ({humanRaiseAmt})</span>
                </button>
              )}

              {canSideshow && (
                <button
                  onClick={() => void handleRequestSideshow()}
                  disabled={!isMyTurn || localPlayer.isPacked}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500/20 px-4 py-2.5 text-xs sm:text-sm font-semibold text-sky-100 ring-1 ring-sky-400/35 transition hover:bg-sky-500/30 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Handshake className="h-4 w-4" />
                  <span>Sideshow</span>
                </button>
              )}

              {canShow && (
                <button
                  onClick={() => performPlayerAction(localSeatIdx, 'show')}
                  disabled={!isMyTurn || localPlayer.isPacked}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Trophy className="h-4 w-4" />
                  <span>Show ({humanCallAmt})</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
        <span className="font-semibold text-slate-300">Hand Ranks:</span>
        <span>Trail</span>
        <span aria-hidden="true">›</span>
        <span>Pure Sequence</span>
        <span aria-hidden="true">›</span>
        <span>Sequence</span>
        <span aria-hidden="true">›</span>
        <span>Color</span>
        <span aria-hidden="true">›</span>
        <span>Pair</span>
        <span aria-hidden="true">›</span>
        <span>High Card</span>
      </div>

      {winnerInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl glass-card p-6 text-center shadow-2xl animate-pop-in">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
              <Trophy className="h-8 w-8" />
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              {winnerInfo.player.id === localPlayer.id ? 'Pot Won!' : `${winnerInfo.player.name} Wins`}
            </h2>
            <p className="mt-1 text-sm font-medium text-amber-300">{winnerInfo.handName}</p>
            <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-white/5 py-2.5 font-mono text-sm font-semibold">
              <Coins className="h-4 w-4 text-amber-400" />
              <span className={winnerInfo.player.id === localPlayer.id ? 'text-emerald-400' : 'text-rose-400'}>
                {winnerInfo.player.id === localPlayer.id
                  ? `+${(winnerInfo.potWon - localPlayer.totalContributed).toLocaleString()}`
                  : `-${localPlayer.totalContributed.toLocaleString()}`}{' '}
                net coins
              </span>
            </div>
            <div className="mt-5 flex gap-2.5">
              <button onClick={onExit} className="flex-1 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15">
                Lobby
              </button>
              {isHost && (
                <button
                  onClick={handleNewRound}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Next Hand</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
