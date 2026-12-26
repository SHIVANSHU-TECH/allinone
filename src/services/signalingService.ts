/**
 * Clean signaling interface & local adapter for In-Room Voice/Video Calls
 * and Room-Synced Music playback.
 *
 * Swap `createLocalSignalingAdapter()` with a LiveKit, Agora, or custom
 * WebRTC WebSocket implementation without changing CallPanel or MusicPlayer UI.
 */

export type CallMode = 'idle' | 'audio' | 'video';

export interface SignalOfferPayload {
  roomCode: string;
  peerId: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

export interface RoomSyncEvent {
  type: 'music:play' | 'music:pause' | 'music:track' | 'music:seek' | 'call:mode';
  roomCode: string;
  senderId: string;
  payload: Record<string, unknown>;
}

export interface CallSignalingAdapter {
  providerName: string;
  connect(roomCode: string, localPeerId: string): Promise<void>;
  disconnect(): Promise<void>;
  publishLocalMediaState(state: { mode: CallMode; micEnabled: boolean; camEnabled: boolean }): void;
  sendSignal(event: SignalOfferPayload): void;
  broadcastRoomSync(event: RoomSyncEvent): void;
  onSignal(cb: (event: SignalOfferPayload) => void): () => void;
  onRoomSync(cb: (event: RoomSyncEvent) => void): () => void;
}

export function createLocalSignalingAdapter(): CallSignalingAdapter {
  const signalListeners = new Set<(event: SignalOfferPayload) => void>();
  const syncListeners = new Set<(event: RoomSyncEvent) => void>();

  return {
    providerName: 'local-loopback',
    async connect() {
      // Drop-in point for WebSocket / LiveKit Room.connect() / Agora join()
    },
    async disconnect() {
      signalListeners.clear();
      syncListeners.clear();
    },
    publishLocalMediaState() {
      // Drop-in point for broadcasting track mute/unmute metadata
    },
    sendSignal(event) {
      signalListeners.forEach((cb) => cb(event));
    },
    broadcastRoomSync(event) {
      syncListeners.forEach((cb) => cb(event));
    },
    onSignal(cb) {
      signalListeners.add(cb);
      return () => signalListeners.delete(cb);
    },
    onRoomSync(cb) {
      syncListeners.add(cb);
      return () => syncListeners.delete(cb);
    },
  };
}
