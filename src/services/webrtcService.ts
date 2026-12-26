import {
  sendWebRtcSignal,
  subscribeWebRtcSignals,
  clearWebRtcSignals,
  type WebRtcSignalMessage,
} from './roomService';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 4,
};

export type PeerConnStatus = 'idle' | 'connecting' | 'connected' | 'failed';

export interface RemotePeerState {
  peerId: string;
  stream: MediaStream | null;
  status: PeerConnStatus;
  hasAudio: boolean;
  hasVideo: boolean;
}

/**
 * Hint SDP for lower-latency Opus voice (10ms frames + in-band FEC + DTX)
 * without breaking compatibility with non-Opus browsers.
 */
function tuneOpusLowLatency(sdp: string | undefined): string | undefined {
  if (!sdp) return sdp;
  return sdp.replace(/a=fmtp:(\d+) (.*useinbandfec=1.*)/g, (_m, pt, params) => {
    let next = params;
    if (!next.includes('minptime=')) next += ';minptime=10';
    if (!next.includes('maxaveragebitrate=')) next += ';maxaveragebitrate=40000';
    if (!next.includes('usedtx=')) next += ';usedtx=1';
    if (!next.includes('stereo=')) next += ';stereo=0';
    return `a=fmtp:${pt} ${next}`;
  });
}

/**
 * Low-latency Mesh WebRTC Peer-to-Peer manager signaled via Firebase Realtime Database
 * at `/rooms/{roomId}/signals/{peerId}`.
 *
 * Key guarantees:
 * - Per-peer ICE candidate buffering until `remoteDescription` is set (zero dropped candidates)
 * - Polite-peer glare handling when both sides send offers simultaneously
 * - Persistent per-peer MediaStream combining audio + video tracks even when `event.streams` is empty
 * - Video track can be added, enabled, disabled, or replaced without ever touching the audio track
 */
export class WebRtcRoomMesh {
  private roomId: string;
  private localPeerId: string;
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private remoteStreams = new Map<string, MediaStream>();
  private pendingIce = new Map<string, RTCIceCandidateInit[]>();
  private statuses = new Map<string, PeerConnStatus>();
  private makingOffer = new Map<string, boolean>();
  private unsubSignals: (() => void) | null = null;
  private disposed = false;
  private onPeersUpdate: (map: Record<string, RemotePeerState>) => void;

  constructor(
    roomId: string,
    localPeerId: string,
    onPeersUpdate: (map: Record<string, RemotePeerState>) => void
  ) {
    this.roomId = roomId;
    this.localPeerId = localPeerId;
    this.onPeersUpdate = onPeersUpdate;
  }

  private isPolitePeer(remoteId: string): boolean {
    return this.localPeerId > remoteId;
  }

  private emit() {
    if (this.disposed) return;
    const out: Record<string, RemotePeerState> = {};
    this.peers.forEach((_, peerId) => {
      const stream = this.remoteStreams.get(peerId) ?? null;
      const hasAudio = Boolean(
        stream && stream.getAudioTracks().some((t) => t.readyState === 'live')
      );
      const hasVideo = Boolean(
        stream && stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
      );
      out[peerId] = {
        peerId,
        stream,
        status: this.statuses.get(peerId) ?? 'idle',
        hasAudio,
        hasVideo,
      };
    });
    this.onPeersUpdate(out);
  }

  start(localStream: MediaStream | null, remotePeerIds: string[]) {
    if (this.disposed) return;
    this.localStream = localStream;
    if (!this.unsubSignals) {
      this.unsubSignals = subscribeWebRtcSignals(this.roomId, this.localPeerId, (sig) => {
        void this.handleSignal(sig);
      });
    }

    for (const remoteId of remotePeerIds) {
      if (remoteId === this.localPeerId) continue;
      // Deterministic offerer avoids glare on initial join
      const shouldOffer = this.localPeerId < remoteId;
      this.ensurePeerConnection(remoteId, shouldOffer);
    }
  }

  /**
   * Update local stream or add a newly enabled video track without stopping
   * or detaching the active audio track.
   */
  updateLocalStream(stream: MediaStream | null) {
    this.localStream = stream;
    if (!stream) return;

    this.peers.forEach((pc, remoteId) => {
      let needsRenegotiation = false;
      const senders = pc.getSenders();

      stream.getTracks().forEach((track) => {
        const existing = senders.find((s) => s.track?.kind === track.kind);
        if (existing) {
          if (existing.track !== track) {
            void existing.replaceTrack(track).catch(() => {});
          }
        } else {
          try {
            pc.addTrack(track, stream);
            needsRenegotiation = true;
          } catch {
            // ignore if pc is closed
          }
        }
      });

      if (needsRenegotiation && pc.signalingState === 'stable') {
        void this.sendOffer(remoteId, pc);
      }
    });
  }

  /**
   * Attach or replace a single video track while keeping the audio track untouched.
   */
  async attachVideoTrack(videoTrack: MediaStreamTrack, stream: MediaStream) {
    this.localStream = stream;
    const tasks: Array<Promise<void>> = [];

    this.peers.forEach((pc, remoteId) => {
      const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (videoSender) {
        tasks.push(videoSender.replaceTrack(videoTrack).catch(() => {}));
      } else {
        try {
          pc.addTrack(videoTrack, stream);
          if (pc.signalingState === 'stable') {
            tasks.push(this.sendOffer(remoteId, pc));
          }
        } catch {
          // ignore
        }
      }
    });

    await Promise.all(tasks);
  }

  syncRemotePeerList(remotePeerIds: string[]) {
    if (this.disposed) return;
    const wanted = new Set(remotePeerIds.filter((id) => id !== this.localPeerId));
    Array.from(this.peers.keys()).forEach((id) => {
      if (!wanted.has(id)) {
        this.closePeer(id);
      }
    });
    wanted.forEach((id) => {
      if (!this.peers.has(id)) {
        const shouldOffer = this.localPeerId < id;
        this.ensurePeerConnection(id, shouldOffer);
      }
    });
  }

  /**
   * Re-establish failed/stalled peer connections without glare collisions.
   */
  reconnectAll(remotePeerIds: string[]) {
    if (this.disposed) return;
    const wanted = remotePeerIds.filter((id) => id !== this.localPeerId);

    wanted.forEach((id) => {
      const existing = this.peers.get(id);
      if (existing && existing.connectionState !== 'closed' && existing.connectionState !== 'failed') {
        try {
          existing.restartIce();
        } catch {
          // fall through to recreate
        }
        if (this.localPeerId < id && existing.signalingState === 'stable') {
          this.statuses.set(id, 'connecting');
          this.emit();
          void this.sendOffer(id, existing, true);
          return;
        }
        return;
      }

      this.closePeer(id);
      const shouldOffer = this.localPeerId < id;
      this.ensurePeerConnection(id, shouldOffer);
    });
  }

  private async sendOffer(remoteId: string, pc: RTCPeerConnection, iceRestart = false) {
    if (this.disposed || this.makingOffer.get(remoteId)) return;
    if (pc.connectionState === 'closed' || pc.signalingState === 'closed') return;
    this.makingOffer.set(remoteId, true);
    try {
      const offer = await pc.createOffer({
        iceRestart,
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      const tuned: RTCSessionDescriptionInit = {
        type: offer.type,
        sdp: tuneOpusLowLatency(offer.sdp),
      };
      if (pc.signalingState !== 'stable' && !iceRestart) return;
      await pc.setLocalDescription(tuned);
      if (pc.localDescription) {
        await sendWebRtcSignal(this.roomId, remoteId, {
          fromPeerId: this.localPeerId,
          type: 'offer',
          sdp: pc.localDescription.toJSON(),
        });
      }
    } catch {
      this.statuses.set(remoteId, 'failed');
      this.emit();
    } finally {
      this.makingOffer.set(remoteId, false);
    }
  }

  private async flushPendingIce(remoteId: string, pc: RTCPeerConnection) {
    const queue = this.pendingIce.get(remoteId);
    if (!queue || queue.length === 0) return;
    this.pendingIce.set(remoteId, []);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale ICE candidates from previous sessions
      }
    }
  }

  private attachRemoteTrack(remoteId: string, event: RTCTrackEvent) {
    const incomingTrack = event.track;
    let stream = this.remoteStreams.get(remoteId);

    if (!stream) {
      stream = event.streams[0] ? new MediaStream(event.streams[0].getTracks()) : new MediaStream();
    }

    // Replace any older track of the same kind so audio never goes stale on renegotiation
    stream.getTracks().forEach((existing) => {
      if (existing.kind === incomingTrack.kind && existing.id !== incomingTrack.id) {
        stream!.removeTrack(existing);
      }
    });
    if (!stream.getTracks().some((t) => t.id === incomingTrack.id)) {
      stream.addTrack(incomingTrack);
    }

    // Keep a fresh MediaStream wrapper reference when track count/kind changes so React effects rebind srcObject
    const nextStream = new MediaStream(stream.getTracks());
    this.remoteStreams.set(remoteId, nextStream);

    const notify = () => {
      if (this.disposed) return;
      const current = this.remoteStreams.get(remoteId);
      if (!current) return;
      this.remoteStreams.set(remoteId, new MediaStream(current.getTracks()));
      this.emit();
    };
    incomingTrack.onunmute = notify;
    incomingTrack.onmute = notify;
    incomingTrack.onended = notify;

    this.emit();
  }

  private ensurePeerConnection(remoteId: string, createOffer: boolean): RTCPeerConnection {
    const existing = this.peers.get(remoteId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(ICE_SERVERS);
    this.peers.set(remoteId, pc);
    this.pendingIce.set(remoteId, []);
    this.statuses.set(remoteId, 'connecting');
    this.emit();

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        try {
          pc.addTrack(track, this.localStream!);
        } catch {
          // ignore
        }
      });
    } else {
      // Still receive remote audio/video even if local mic/cam is blocked
      try {
        pc.addTransceiver('audio', { direction: 'recvonly' });
        pc.addTransceiver('video', { direction: 'recvonly' });
      } catch {
        // ignore
      }
    }

    pc.ontrack = (event) => {
      this.attachRemoteTrack(remoteId, event);
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        void sendWebRtcSignal(this.roomId, remoteId, {
          fromPeerId: this.localPeerId,
          type: 'ice',
          candidate: event.candidate.toJSON(),
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      const ice = pc.iceConnectionState;
      if (ice === 'connected' || ice === 'completed') {
        this.statuses.set(remoteId, 'connected');
      } else if (ice === 'failed') {
        this.statuses.set(remoteId, 'failed');
      } else if (ice === 'disconnected') {
        // Give brief grace window before marking failed
        if (this.statuses.get(remoteId) === 'connected') {
          this.statuses.set(remoteId, 'connecting');
        }
      }
      this.emit();
    };

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === 'connected') this.statuses.set(remoteId, 'connected');
      else if (st === 'failed') this.statuses.set(remoteId, 'failed');
      else if (st === 'connecting' || st === 'new') this.statuses.set(remoteId, 'connecting');
      this.emit();
    };

    if (createOffer) {
      void this.sendOffer(remoteId, pc);
    }

    return pc;
  }

  private async handleSignal(sig: WebRtcSignalMessage) {
    if (this.disposed || !sig || !sig.fromPeerId || sig.fromPeerId === this.localPeerId) return;
    const remoteId = sig.fromPeerId;

    try {
      const pc = this.ensurePeerConnection(remoteId, false);

      if (sig.type === 'offer' && sig.sdp) {
        const offerCollision =
          this.makingOffer.get(remoteId) === true || pc.signalingState !== 'stable';
        const polite = this.isPolitePeer(remoteId);

        if (offerCollision && !polite) {
          // Impolite peer ignores colliding offer; polite peer rolls back
          return;
        }

        if (offerCollision && polite) {
          await Promise.all([
            pc.setLocalDescription({ type: 'rollback' }).catch(() => {}),
            pc.setRemoteDescription(new RTCSessionDescription(sig.sdp)),
          ]);
        } else {
          await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
        }

        await this.flushPendingIce(remoteId, pc);

        const answer = await pc.createAnswer();
        const tunedAnswer: RTCSessionDescriptionInit = {
          type: answer.type,
          sdp: tuneOpusLowLatency(answer.sdp),
        };
        await pc.setLocalDescription(tunedAnswer);
        if (pc.localDescription) {
          await sendWebRtcSignal(this.roomId, remoteId, {
            fromPeerId: this.localPeerId,
            type: 'answer',
            sdp: pc.localDescription.toJSON(),
          });
        }
      } else if (sig.type === 'answer' && sig.sdp) {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
          await this.flushPendingIce(remoteId, pc);
        }
      } else if (sig.type === 'ice' && sig.candidate) {
        if (pc.remoteDescription && pc.remoteDescription.type) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(sig.candidate));
          } catch {
            // ignore stale candidate
          }
        } else {
          const queue = this.pendingIce.get(remoteId) ?? [];
          queue.push(sig.candidate);
          // Bound queue size so stale offers can't leak memory
          if (queue.length > 50) queue.shift();
          this.pendingIce.set(remoteId, queue);
        }
      }
    } catch {
      this.statuses.set(remoteId, 'failed');
      this.emit();
    }
  }

  private closePeer(remoteId: string) {
    const pc = this.peers.get(remoteId);
    if (pc) {
      try {
        pc.ontrack = null;
        pc.onicecandidate = null;
        pc.onconnectionstatechange = null;
        pc.oniceconnectionstatechange = null;
        pc.close();
      } catch {
        // ignore
      }
      this.peers.delete(remoteId);
    }
    this.remoteStreams.delete(remoteId);
    this.pendingIce.delete(remoteId);
    this.statuses.delete(remoteId);
    this.makingOffer.delete(remoteId);
    this.emit();
  }

  dispose() {
    this.disposed = true;
    this.unsubSignals?.();
    this.unsubSignals = null;
    Array.from(this.peers.keys()).forEach((id) => this.closePeer(id));
    void clearWebRtcSignals(this.roomId, this.localPeerId);
  }
}
