import {
  get,
  onChildAdded,
  onDisconnect,
  onValue,
  push,
  ref,
  remove,
  set,
  update,
} from 'firebase/database';
import { BOT_ROSTER, type GameId, type RoomChatMessage, type StakeTierId } from '../types/game';
import { ensureAnonymousAuth, rtdb, runAtomicCoinTransaction } from './firebase';

export type RtdbGameType = 'mudo' | 'onu' | 'meripatti';

export interface OnlinePlayerRecord {
  uid: string;
  username: string;
  avatarId: string;
  isBot: boolean;
  ready: boolean;
  online: boolean;
  seatIndex: number;
  joinedAt: number;
}

export interface OnlineRoomRecord {
  roomId: string;
  roomCode: string;
  hostUid: string;
  gameType: RtdbGameType;
  stakeTier: StakeTierId;
  entryFee: number;
  maxPlayers: number;
  status: 'waiting' | 'playing' | 'finished';
  createdAt: number;
  players: Record<string, OnlinePlayerRecord>;
}

export interface WebRtcSignalMessage {
  id?: string;
  fromPeerId: string;
  type: 'offer' | 'answer' | 'ice';
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  timestamp: number;
}

export interface SyncedMusicState {
  trackId: string;
  trackUrl: string;
  trackTitle: string;
  isPlaying: boolean;
  timestamp: number; // track position in seconds
  updatedAt: number; // epoch ms when state changed
  updatedBy: string;
}

export function toRtdbGameType(gameId: GameId): RtdbGameType {
  return gameId === 'meri-patti' ? 'meripatti' : gameId;
}

export function fromRtdbGameType(gameType: RtdbGameType): GameId {
  return gameType === 'meripatti' ? 'meri-patti' : gameType;
}

function makeRoomCode(_gameType: RtdbGameType): string {
  let num = '';
  for (let i = 0; i < 4; i++) {
    num += String(Math.floor(Math.random() * 10));
  }
  return `CY-${num}`;
}

function normalizeRoomCodeKey(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function generateUniqueRoomCode(gameType: RtdbGameType): Promise<string> {
  if (!rtdb) return makeRoomCode(gameType);
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate = makeRoomCode(gameType);
    const snap = await get(ref(rtdb, `roomCodes/${normalizeRoomCodeKey(candidate)}`));
    if (!snap.exists()) return candidate;
  }
  return makeRoomCode(gameType);
}

/**
 * Registers Firebase onDisconnect hooks for a real player so their
 * online flag clears automatically if their tab drops.
 */
function registerPlayerDisconnect(roomId: string, uid: string): void {
  if (!rtdb) return;
  try {
    const onlineRef = ref(rtdb, `rooms/${roomId}/players/${uid}/online`);
    void onDisconnect(onlineRef).set(false);
    const readyRef = ref(rtdb, `rooms/${roomId}/players/${uid}/ready`);
    void onDisconnect(readyRef).set(false);
  } catch {
    // ignore
  }
}

/**
 * Creates a live multiplayer room at `/rooms/{roomId}` and indexes it
 * at `/roomCodes/{code}`. Deducts the host's entry fee atomically.
 */
export async function createOnlineRoom(params: {
  gameId: GameId;
  stakeTier: StakeTierId;
  entryFee: number;
  maxPlayers: number;
  username: string;
  avatarId: string;
  fallbackCoins: number;
}): Promise<{ ok: true; room: OnlineRoomRecord; uid: string; newBalance: number | null } | { ok: false; error: string }> {
  if (!rtdb) {
    return { ok: false, error: 'Realtime Database is not configured. Use Play vs Bots or configure VITE_FIREBASE_DATABASE_URL.' };
  }

  const user = await ensureAnonymousAuth();
  if (!user) {
    return { ok: false, error: 'Enable Anonymous Auth in Firebase Console to create online rooms.' };
  }

  const tx = await runAtomicCoinTransaction(user.uid, -params.entryFee, {
    fallbackStartingCoins: params.fallbackCoins,
  });
  if (!tx.committed && tx.reason === 'insufficient_funds') {
    return { ok: false, error: 'Not enough coins for this table entry fee.' };
  }

  try {
    const gameType = toRtdbGameType(params.gameId);
    const roomCode = await generateUniqueRoomCode(gameType);
    const roomRef = push(ref(rtdb, 'rooms'));
    const roomId = roomRef.key || `room_${Date.now()}`;
    const hostPlayer: OnlinePlayerRecord = {
      uid: user.uid,
      username: params.username.slice(0, 24) || 'Host',
      avatarId: params.avatarId,
      isBot: false,
      ready: true,
      online: true,
      seatIndex: 0,
      joinedAt: Date.now(),
    };
    const room: OnlineRoomRecord = {
      roomId,
      roomCode,
      hostUid: user.uid,
      gameType,
      stakeTier: params.stakeTier,
      entryFee: params.entryFee,
      maxPlayers: Math.min(4, Math.max(2, params.maxPlayers)),
      status: 'waiting',
      createdAt: Date.now(),
      players: { [user.uid]: hostPlayer },
    };

    await set(roomRef, room);
    await set(ref(rtdb, `roomCodes/${normalizeRoomCodeKey(roomCode)}`), roomId);
    registerPlayerDisconnect(roomId, user.uid);

    return { ok: true, room, uid: user.uid, newBalance: tx.newBalance };
  } catch (err) {
    // Refund entry fee if room creation failed
    if (tx.committed) {
      void runAtomicCoinTransaction(user.uid, params.entryFee);
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not create online room. Check Realtime Database rules.',
    };
  }
}

/**
 * Joins an existing live room by its 6-character code, deducting the entry fee atomically.
 */
export async function joinOnlineRoomByCode(params: {
  roomCode: string;
  username: string;
  avatarId: string;
  fallbackCoins: number;
}): Promise<{ ok: true; room: OnlineRoomRecord; uid: string; newBalance: number | null } | { ok: false; error: string }> {
  if (!rtdb) {
    return { ok: false, error: 'Realtime Database is not configured. Use Play vs Bots instead.' };
  }

  const cleaned = normalizeRoomCodeKey(params.roomCode);
  if (cleaned.length < 4) {
    return { ok: false, error: 'Enter a valid ChaarYaar room code (e.g. CY-4092).' };
  }

  const user = await ensureAnonymousAuth();
  if (!user) {
    return { ok: false, error: 'Enable Anonymous Auth in Firebase Console to join online rooms.' };
  }

  try {
    const codeSnap = await get(ref(rtdb, `roomCodes/${cleaned}`));
    if (!codeSnap.exists()) {
      return { ok: false, error: `Room "${params.roomCode.trim().toUpperCase()}" was not found.` };
    }
    const roomId = String(codeSnap.val());
    const roomSnap = await get(ref(rtdb, `rooms/${roomId}`));
    if (!roomSnap.exists()) {
      return { ok: false, error: 'That room has expired or closed.' };
    }

    const room = roomSnap.val() as OnlineRoomRecord;
    const existingPlayers = room.players || {};
    const alreadyIn = Boolean(existingPlayers[user.uid]);

    if (!alreadyIn) {
      const count = Object.keys(existingPlayers).length;
      if (count >= room.maxPlayers) {
        return { ok: false, error: 'That room is already full.' };
      }
      if (room.status !== 'waiting') {
        return { ok: false, error: 'That match has already started.' };
      }

      const tx = await runAtomicCoinTransaction(user.uid, -room.entryFee, {
        fallbackStartingCoins: params.fallbackCoins,
      });
      if (!tx.committed && tx.reason === 'insufficient_funds') {
        return { ok: false, error: `Need ${room.entryFee} coins to join this room.` };
      }

      const usedSeats = new Set(Object.values(existingPlayers).map((p) => p.seatIndex));
      let seatIndex = 0;
      while (usedSeats.has(seatIndex) && seatIndex < 4) seatIndex++;

      const joiner: OnlinePlayerRecord = {
        uid: user.uid,
        username: params.username.slice(0, 24) || 'Player',
        avatarId: params.avatarId,
        isBot: false,
        ready: false,
        online: true,
        seatIndex,
        joinedAt: Date.now(),
      };
      await set(ref(rtdb, `rooms/${roomId}/players/${user.uid}`), joiner);
      registerPlayerDisconnect(roomId, user.uid);
      return {
        ok: true,
        room: { ...room, players: { ...existingPlayers, [user.uid]: joiner } },
        uid: user.uid,
        newBalance: tx.newBalance,
      };
    }

    await update(ref(rtdb, `rooms/${roomId}/players/${user.uid}`), { online: true });
    registerPlayerDisconnect(roomId, user.uid);
    return { ok: true, room, uid: user.uid, newBalance: null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to join room. Check Realtime Database permissions.',
    };
  }
}

/**
 * Subscribes to live room metadata, player list, ready states, and performs
 * automatic host migration when the current host goes offline or leaves.
 */
export function subscribeRoom(
  roomId: string,
  localUid: string,
  onUpdate: (room: OnlineRoomRecord | null) => void
): () => void {
  if (!rtdb) return () => {};
  const roomRef = ref(rtdb, `rooms/${roomId}`);
  return onValue(
    roomRef,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      const room = snap.val() as OnlineRoomRecord;
      const players = Object.values(room.players || {});
      const currentHost = room.players?.[room.hostUid];

      // Automatic host migration if current host left or disconnected
      if (!currentHost || (!currentHost.online && !currentHost.isBot)) {
        const candidates = players
          .filter((p) => !p.isBot && p.online)
          .sort((a, b) => a.joinedAt - b.joinedAt);
        if (candidates.length > 0 && candidates[0].uid === localUid) {
          void update(ref(rtdb!, `rooms/${roomId}`), { hostUid: localUid }).catch(() => {});
        }
      }

      onUpdate(room);
    },
    () => {
      onUpdate(null);
    }
  );
}

export async function togglePlayerReady(roomId: string, uid: string, ready: boolean): Promise<void> {
  if (!rtdb) return;
  await update(ref(rtdb, `rooms/${roomId}/players/${uid}`), { ready });
}

export async function fillEmptySeatsWithBots(room: OnlineRoomRecord): Promise<void> {
  if (!rtdb) return;
  const players = room.players || {};
  const usedSeats = new Set(Object.values(players).map((p) => p.seatIndex));
  const usedNames = new Set(Object.values(players).map((p) => p.username));
  const availableBots = BOT_ROSTER.filter((b) => !usedNames.has(b.name));

  const updates: Record<string, OnlinePlayerRecord> = {};
  let botIdx = 0;
  for (let seat = 0; seat < room.maxPlayers; seat++) {
    if (usedSeats.has(seat)) continue;
    const bot = availableBots[botIdx % availableBots.length] ?? BOT_ROSTER[seat % BOT_ROSTER.length];
    const botUid = `bot_${bot.id}_${seat}`;
    updates[`rooms/${room.roomId}/players/${botUid}`] = {
      uid: botUid,
      username: bot.name,
      avatarId: bot.avatarId,
      isBot: true,
      ready: true,
      online: true,
      seatIndex: seat,
      joinedAt: Date.now() + seat,
    };
    botIdx++;
  }

  if (Object.keys(updates).length > 0) {
    await update(ref(rtdb), updates);
  }
}

export async function startOnlineMatch(roomId: string): Promise<void> {
  if (!rtdb) return;
  await update(ref(rtdb, `rooms/${roomId}`), { status: 'playing' });
}

export async function leaveOnlineRoom(roomId: string, uid: string, roomCode?: string): Promise<void> {
  if (!rtdb) return;
  try {
    await remove(ref(rtdb, `rooms/${roomId}/players/${uid}`));
    const remainingSnap = await get(ref(rtdb, `rooms/${roomId}/players`));
    const remaining = remainingSnap.val() as Record<string, OnlinePlayerRecord> | null;
    const realPlayers = remaining ? Object.values(remaining).filter((p) => !p.isBot) : [];
    if (realPlayers.length === 0) {
      await remove(ref(rtdb, `rooms/${roomId}`));
      if (roomCode) await remove(ref(rtdb, `roomCodes/${normalizeRoomCodeKey(roomCode)}`));
    }
  } catch {
    // ignore cleanup errors
  }
}

/* -------------------------------------------------------------------------- */
/* Synchronized Game State & Private Hands                                    */
/* -------------------------------------------------------------------------- */

export async function writeGameState<T extends object>(roomId: string, state: T): Promise<void> {
  if (!rtdb) return;
  await set(ref(rtdb, `rooms/${roomId}/gameState`), {
    ...state,
    updatedAt: Date.now(),
  });
}

export function subscribeGameState<T>(roomId: string, cb: (state: T | null) => void): () => void {
  if (!rtdb) return () => {};
  return onValue(
    ref(rtdb, `rooms/${roomId}/gameState`),
    (snap) => cb(snap.exists() ? (snap.val() as T) : null),
    () => {}
  );
}

export async function writePrivateHand(roomId: string, uid: string, cards: unknown): Promise<void> {
  if (!rtdb) return;
  await set(ref(rtdb, `rooms/${roomId}/privateHands/${uid}`), cards);
}

export function subscribePrivateHand<T>(roomId: string, uid: string, cb: (cards: T | null) => void): () => void {
  if (!rtdb) return () => {};
  return onValue(
    ref(rtdb, `rooms/${roomId}/privateHands/${uid}`),
    (snap) => cb(snap.exists() ? (snap.val() as T) : null),
    () => {}
  );
}

export async function readAllPrivateHands<T>(roomId: string): Promise<Record<string, T>> {
  if (!rtdb) return {};
  try {
    const snap = await get(ref(rtdb, `rooms/${roomId}/privateHands`));
    return (snap.val() as Record<string, T>) || {};
  } catch {
    return {};
  }
}

/* -------------------------------------------------------------------------- */
/* WebRTC Signaling via /rooms/{roomId}/signals/{peerId}                      */
/* -------------------------------------------------------------------------- */

export async function sendWebRtcSignal(
  roomId: string,
  targetPeerId: string,
  payload: Omit<WebRtcSignalMessage, 'id' | 'timestamp'>
): Promise<void> {
  if (!rtdb) return;
  const listRef = ref(rtdb, `rooms/${roomId}/signals/${targetPeerId}`);
  await push(listRef, {
    ...payload,
    timestamp: Date.now(),
  });
}

export function subscribeWebRtcSignals(
  roomId: string,
  myPeerId: string,
  cb: (msg: WebRtcSignalMessage) => void
): () => void {
  if (!rtdb) return () => {};
  const sigRef = ref(rtdb, `rooms/${roomId}/signals/${myPeerId}`);
  return onChildAdded(
    sigRef,
    (snap) => {
      const val = snap.val() as WebRtcSignalMessage | null;
      if (val) {
        cb({ ...val, id: snap.key ?? undefined });
        if (snap.key) {
          void remove(ref(rtdb!, `rooms/${roomId}/signals/${myPeerId}/${snap.key}`)).catch(() => {});
        }
      }
    },
    () => {}
  );
}

export async function clearWebRtcSignals(roomId: string, myPeerId: string): Promise<void> {
  if (!rtdb) return;
  await remove(ref(rtdb, `rooms/${roomId}/signals/${myPeerId}`)).catch(() => {});
}

/* -------------------------------------------------------------------------- */
/* Synced Music State via /rooms/{roomId}/musicState                          */
/* -------------------------------------------------------------------------- */

export async function updateMusicState(roomId: string, state: SyncedMusicState): Promise<void> {
  if (!rtdb) return;
  await set(ref(rtdb, `rooms/${roomId}/musicState`), state).catch(() => {});
}

export function subscribeMusicState(roomId: string, cb: (state: SyncedMusicState | null) => void): () => void {
  if (!rtdb) return () => {};
  return onValue(
    ref(rtdb, `rooms/${roomId}/musicState`),
    (snap) => cb(snap.exists() ? (snap.val() as SyncedMusicState) : null),
    () => {}
  );
}

/* -------------------------------------------------------------------------- */
/* Room Chat Messages via /rooms/{roomId}/messages                            */
/* -------------------------------------------------------------------------- */

export async function sendRoomChatMessage(roomId: string, msg: Omit<RoomChatMessage, 'id'>): Promise<void> {
  if (!rtdb) return;
  const listRef = ref(rtdb, `rooms/${roomId}/messages`);
  await push(listRef, {
    ...msg,
    text: msg.text.slice(0, 160),
  }).catch(() => {});
}

export function subscribeRoomChat(roomId: string, cb: (msg: RoomChatMessage) => void): () => void {
  if (!rtdb) return () => {};
  const listRef = ref(rtdb, `rooms/${roomId}/messages`);
  return onChildAdded(
    listRef,
    (snap) => {
      const val = snap.val() as Omit<RoomChatMessage, 'id'> | null;
      if (val && snap.key) {
        cb({ ...val, id: snap.key });
      }
    },
    () => {}
  );
}
