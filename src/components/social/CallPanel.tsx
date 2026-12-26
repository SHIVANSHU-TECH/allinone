import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  UserPlus,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RoomParticipant } from '../../types/game';
import type { CallMode } from '../../services/signalingService';
import { WebRtcRoomMesh, type RemotePeerState } from '../../services/webrtcService';
import { soundEngine } from '../../services/soundService';
import { AvatarView } from '../ui/AvatarView';

interface CallPanelProps {
  roomCode: string;
  participants: RoomParticipant[];
  isOnline?: boolean;
  roomId?: string;
  localUid?: string;
  onInviteOrAddBot?: () => void;
}

const VOICE_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: 1,
  sampleRate: 48000,
  // `latency` is supported in Chromium; non-supporting browsers fall back via catch below
  ...({ latency: 0.01 } as MediaTrackConstraints),
};

const FALLBACK_VOICE_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

function RemoteVideoTile({
  peer,
  remoteState,
  speaking,
  audioLevel,
  playbackRetryTick,
  onAutoplayBlocked,
  registerAudioEl,
}: {
  peer: RoomParticipant;
  remoteState?: RemotePeerState;
  speaking: boolean;
  audioLevel: number;
  playbackRetryTick: number;
  onAutoplayBlocked: () => void;
  registerAudioEl: (peerId: string, el: HTMLAudioElement | null) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const hasVideo = Boolean(
    remoteState?.stream &&
      remoteState.stream.getVideoTracks().some((t) => t.enabled && t.readyState === 'live')
  );
  const hasAudio = Boolean(
    remoteState?.hasAudio ||
      (remoteState?.stream &&
        remoteState.stream.getAudioTracks().some((t) => t.readyState === 'live'))
  );

  // Register dedicated <audio> element so the Refresh Call button can unlock autoplay on all peers
  useEffect(() => {
    registerAudioEl(peer.id, audioRef.current);
    return () => registerAudioEl(peer.id, null);
  }, [peer.id, registerAudioEl]);

  // Attach audio track to an ALWAYS-MOUNTED <audio> element (never display:none on video!)
  // so voice plays reliably in both Audio-Only and Video Call modes on every browser.
  useEffect(() => {
    const audioEl = audioRef.current;
    const stream = remoteState?.stream ?? null;
    if (!audioEl) return;

    if (!stream) {
      audioEl.srcObject = null;
      return;
    }

    const audioTracks = stream.getAudioTracks();
    const audioOnlyStream = audioTracks.length > 0 ? new MediaStream(audioTracks) : null;
    audioEl.srcObject = audioOnlyStream;
    audioEl.muted = false;
    audioEl.volume = 1;

    if (audioOnlyStream) {
      void audioEl.play().catch(() => {
        onAutoplayBlocked();
      });
    }
  }, [remoteState?.stream, remoteState?.hasAudio, playbackRetryTick, onAutoplayBlocked]);

  // Attach video track independently (muted here because audio plays via dedicated <audio> above — zero double-echo)
  useEffect(() => {
    const videoEl = videoRef.current;
    const stream = remoteState?.stream ?? null;
    if (!videoEl) return;

    if (!stream || !hasVideo) {
      videoEl.srcObject = null;
      return;
    }

    const videoTracks = stream.getVideoTracks();
    videoEl.srcObject = new MediaStream(videoTracks);
    videoEl.muted = true;
    void videoEl.play().catch(() => {
      // Video autoplay handled silently; audio plays via dedicated <audio> element
    });
  }, [remoteState?.stream, hasVideo, playbackRetryTick]);

  const statusRing =
    speaking
      ? 'ring-[#14B8A6] shadow-[0_0_12px_rgba(20,184,166,0.45)]'
      : remoteState?.status === 'failed'
      ? 'ring-rose-500/70'
      : 'ring-white/10';

  return (
    <div
      className={`relative flex aspect-[4/3] flex-col items-center justify-center overflow-hidden rounded-xl bg-slate-900/80 ring-1 transition ${statusRing}`}
    >
      {/* Dedicated always-mounted audio element for rock-solid remote voice playback */}
      <audio ref={audioRef} autoPlay playsInline className="sr-only" />

      {hasVideo && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="h-full w-full object-cover"
        />
      )}

      {!hasVideo && (
        <AvatarView avatarId={peer.avatarId} name={peer.name} size="md" speaking={speaking} />
      )}

      {/* Live level bar */}
      {hasAudio && audioLevel > 0.04 && (
        <div className="pointer-events-none absolute top-1.5 right-1.5 flex items-end gap-[2px] h-3">
          {[0.55, 1, 0.7].map((mult, idx) => (
            <span
              key={idx}
              className="w-[3px] rounded-full bg-[#14B8A6] transition-all duration-75"
              style={{ height: `${Math.max(20, Math.min(100, audioLevel * 130 * mult))}%` }}
            />
          ))}
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 to-transparent px-2 py-1 text-[10px] font-medium text-white">
        <span className="truncate">{peer.name}</span>
        {remoteState?.status === 'failed' ? (
          <span className="text-[9px] text-rose-300 shrink-0">Retry</span>
        ) : remoteState?.status === 'connected' && hasAudio ? (
          <Volume2
            className={`h-3 w-3 shrink-0 ${speaking ? 'text-[#2DD4BF]' : 'text-emerald-400/80'}`}
          />
        ) : remoteState?.status === 'connected' && !hasAudio && !peer.isBot ? (
          <VolumeX className="h-3 w-3 text-amber-300 shrink-0" />
        ) : remoteState?.status === 'connecting' ? (
          <span className="text-[9px] text-amber-200 shrink-0">...</span>
        ) : null}
      </div>
    </div>
  );
}

export function CallPanel({
  roomCode,
  participants,
  isOnline = false,
  roomId,
  localUid,
  onInviteOrAddBot,
}: CallPanelProps) {
  const [callMode, setCallMode] = useState<CallMode>('idle');
  const [micEnabled, setMicEnabled] = useState<boolean>(true);
  const [camEnabled, setCamEnabled] = useState<boolean>(true);
  const [permissionNote, setPermissionNote] = useState<string | null>(null);
  const [callStatus, setCallStatus] = useState<
    'idle' | 'connecting' | 'live' | 'mic-blocked' | 'no-audio' | 'audio-blocked' | 'offline'
  >('idle');
  const [hasLiveVideo, setHasLiveVideo] = useState<boolean>(false);
  const [hasLiveAudio, setHasLiveAudio] = useState<boolean>(false);
  const [remotePeers, setRemotePeers] = useState<Record<string, RemotePeerState>>({});
  const [audioLevels, setAudioLevels] = useState<Record<string, number>>({});
  const [autoplayBlocked, setAutoplayBlocked] = useState<boolean>(false);
  const [playbackRetryTick, setPlaybackRetryTick] = useState<number>(0);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const meshRef = useRef<WebRtcRoomMesh | null>(null);
  const audioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const participantsRef = useRef<RoomParticipant[]>(participants);
  const analyserCtxRef = useRef<AudioContext | null>(null);
  const analyserNodesRef = useRef<
    Map<string, { analyser: AnalyserNode; source: MediaStreamAudioSourceNode; streamId: string; data: Uint8Array<ArrayBuffer> }>
  >(new Map());
  const micEnabledRef = useRef(micEnabled);

  useEffect(() => {
    participantsRef.current = participants;
  }, [participants]);

  useEffect(() => {
    micEnabledRef.current = micEnabled;
  }, [micEnabled]);

  // Duck background synth music while inside a voice/video call
  useEffect(() => {
    soundEngine.setCallDucking(callMode !== 'idle');
    return () => {
      soundEngine.setCallDucking(false);
    };
  }, [callMode]);

  const registerAudioEl = useCallback((peerId: string, el: HTMLAudioElement | null) => {
    if (el) audioElsRef.current.set(peerId, el);
    else audioElsRef.current.delete(peerId);
  }, []);

  const handleAutoplayBlocked = useCallback(() => {
    setAutoplayBlocked(true);
  }, []);

  const cleanupAnalysers = useCallback(() => {
    analyserNodesRef.current.forEach(({ source, analyser }) => {
      try {
        source.disconnect();
        analyser.disconnect();
      } catch {
        // ignore
      }
    });
    analyserNodesRef.current.clear();
    if (analyserCtxRef.current) {
      analyserCtxRef.current.close().catch(() => {});
      analyserCtxRef.current = null;
    }
  }, []);

  const stopMediaStream = useCallback(() => {
    if (meshRef.current) {
      meshRef.current.dispose();
      meshRef.current = null;
    }
    cleanupAnalysers();
    setRemotePeers({});
    setAudioLevels({});
    setAutoplayBlocked(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    setHasLiveVideo(false);
    setHasLiveAudio(false);
  }, [cleanupAnalysers]);

  useEffect(() => {
    return () => {
      stopMediaStream();
    };
  }, [stopMediaStream]);

  // Keep WebRTC mesh peer list updated as players join/leave (never recreates active stream)
  useEffect(() => {
    if (callMode === 'idle' || !isOnline || !meshRef.current || !localUid) return;
    const remoteHumanIds = participants
      .filter((p) => !p.isBot && p.id !== localUid && p.online !== false)
      .map((p) => p.id);
    meshRef.current.syncRemotePeerList(remoteHumanIds);
  }, [participants, callMode, isOnline, localUid]);

  // Keep local <video> attached strictly muted whenever video preview mounts
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    if (callMode === 'video' && hasLiveVideo && camEnabled && streamRef.current) {
      const videoTracks = streamRef.current.getVideoTracks();
      el.srcObject = videoTracks.length > 0 ? new MediaStream(videoTracks) : null;
      el.muted = true;
      void el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [callMode, hasLiveVideo, camEnabled]);

  // Real AnalyserNode audio-level meter for local mic and remote peers (zero fake random rings)
  useEffect(() => {
    if (callMode === 'idle') {
      cleanupAnalysers();
      setAudioLevels({});
      return;
    }

    const ensureCtx = () => {
      if (!analyserCtxRef.current) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        analyserCtxRef.current = new AudioCtx();
      }
      if (analyserCtxRef.current.state === 'suspended') {
        void analyserCtxRef.current.resume().catch(() => {});
      }
      return analyserCtxRef.current;
    };

    const syncAnalyser = (key: string, stream: MediaStream | null) => {
      const existing = analyserNodesRef.current.get(key);
      const audioTrack = stream?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
      if (!stream || !audioTrack) {
        if (existing) {
          try {
            existing.source.disconnect();
            existing.analyser.disconnect();
          } catch {
            // ignore
          }
          analyserNodesRef.current.delete(key);
        }
        return;
      }
      const streamKey = `${stream.id}-${audioTrack.id}`;
      if (existing && existing.streamId === streamKey) return;

      if (existing) {
        try {
          existing.source.disconnect();
          existing.analyser.disconnect();
        } catch {
          // ignore
        }
        analyserNodesRef.current.delete(key);
      }

      const ctx = ensureCtx();
      if (!ctx) return;
      try {
        const audioOnly = new MediaStream([audioTrack]);
        const source = ctx.createMediaStreamSource(audioOnly);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;
        source.connect(analyser);
        const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        analyserNodesRef.current.set(key, { analyser, source, streamId: streamKey, data });
      } catch {
        // Ignore if browser refuses analyser on remote stream
      }
    };

    const localKey = '__local__';
    syncAnalyser(localKey, streamRef.current);
    Object.entries(remotePeers).forEach(([peerId, state]) => {
      syncAnalyser(peerId, state.stream);
    });

    const interval = window.setInterval(() => {
      const next: Record<string, number> = {};
      analyserNodesRef.current.forEach((entry, key) => {
        if (key === localKey && !micEnabledRef.current) {
          next[key] = 0;
          return;
        }
        entry.analyser.getByteFrequencyData(entry.data);
        let sum = 0;
        for (let i = 0; i < entry.data.length; i++) {
          sum += entry.data[i];
        }
        next[key] = Math.min(1, sum / (entry.data.length * 110));
      });
      setAudioLevels(next);
    }, 110);

    return () => window.clearInterval(interval);
  }, [callMode, hasLiveAudio, remotePeers, cleanupAnalysers]);

  // Derive accurate connection status badge
  useEffect(() => {
    if (callMode === 'idle') {
      setCallStatus('idle');
      return;
    }
    if (autoplayBlocked) {
      setCallStatus('audio-blocked');
      return;
    }
    if (!hasLiveAudio && !isOnline) {
      setCallStatus('mic-blocked');
      return;
    }
    if (!isOnline) {
      setCallStatus('offline');
      return;
    }
    const peerList = Object.values(remotePeers);
    if (!hasLiveAudio) {
      setCallStatus('mic-blocked');
      return;
    }
    if (peerList.length === 0) {
      setCallStatus('live');
      return;
    }
    const anyConnected = peerList.some((p) => p.status === 'connected');
    const anyAudio = peerList.some((p) => p.hasAudio);
    const anyConnecting = peerList.some((p) => p.status === 'connecting');
    if (anyConnected && anyAudio) setCallStatus('live');
    else if (anyConnected && !anyAudio) setCallStatus('no-audio');
    else if (anyConnecting) setCallStatus('connecting');
    else setCallStatus('no-audio');
  }, [callMode, autoplayBlocked, hasLiveAudio, isOnline, remotePeers]);

  const startWebRtcMesh = useCallback(
    (stream: MediaStream | null) => {
      if (!isOnline || !roomId || !localUid) return;
      if (meshRef.current) {
        meshRef.current.updateLocalStream(stream);
        return;
      }
      const mesh = new WebRtcRoomMesh(roomId, localUid, (map) => setRemotePeers(map));
      const remoteHumanIds = participantsRef.current
        .filter((p) => !p.isBot && p.id !== localUid && p.online !== false)
        .map((p) => p.id);
      mesh.start(stream, remoteHumanIds);
      meshRef.current = mesh;
    },
    [isOnline, roomId, localUid]
  );

  const acquireAudioStream = async (): Promise<MediaStream | null> => {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: VOICE_CONSTRAINTS,
        video: false,
      });
    } catch {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: FALLBACK_VOICE_CONSTRAINTS,
          video: false,
        });
      } catch {
        return null;
      }
    }
  };

  const enableVideoTrackOnExistingStream = async (): Promise<boolean> => {
    if (!navigator.mediaDevices?.getUserMedia) return false;
    const stream = streamRef.current;
    if (stream) {
      const existingVideo = stream.getVideoTracks().find((t) => t.readyState === 'live');
      if (existingVideo) {
        existingVideo.enabled = true;
        setHasLiveVideo(true);
        setCamEnabled(true);
        return true;
      }
    }
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 320, max: 640 },
          height: { ideal: 240, max: 480 },
          frameRate: { ideal: 24, max: 30 },
          facingMode: 'user',
        },
        audio: false,
      });
      const videoTrack = camStream.getVideoTracks()[0];
      if (!videoTrack) return false;

      if (!streamRef.current) {
        streamRef.current = new MediaStream([videoTrack]);
      } else {
        streamRef.current.addTrack(videoTrack);
      }
      setHasLiveVideo(true);
      setCamEnabled(true);
      if (meshRef.current) {
        await meshRef.current.attachVideoTrack(videoTrack, streamRef.current);
      }
      return true;
    } catch {
      setPermissionNote('Camera unavailable — continuing with live voice only.');
      setHasLiveVideo(false);
      setCamEnabled(false);
      return false;
    }
  };

  /**
   * Starts a call OR switches smoothly between Audio-Only and Video Call
   * WITHOUT stopping/recreating the live audio track or tearing down WebRTC peers.
   */
  const startOrSwitchCall = async (targetMode: 'audio' | 'video') => {
    setPermissionNote(null);

    // Seamless switch if already in a call!
    if (callMode !== 'idle') {
      if (callMode === targetMode) return;
      setCallMode(targetMode);
      if (targetMode === 'audio') {
        // Only disable video track — audio track stays 100% live!
        if (streamRef.current) {
          streamRef.current.getVideoTracks().forEach((t) => {
            t.enabled = false;
          });
        }
        setCamEnabled(false);
      } else {
        await enableVideoTrackOnExistingStream();
      }
      return;
    }

    setCallMode(targetMode);
    setMicEnabled(true);
    setCamEnabled(targetMode === 'video');
    setAutoplayBlocked(false);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPermissionNote('Media devices unavailable — listening in fallback mode.');
      setHasLiveAudio(false);
      setHasLiveVideo(false);
      startWebRtcMesh(null);
      return;
    }

    // 1. Always acquire optimized low-latency voice first
    const audioStream = await acquireAudioStream();
    if (audioStream) {
      streamRef.current = audioStream;
      setHasLiveAudio(audioStream.getAudioTracks().some((t) => t.readyState === 'live'));
    } else {
      setHasLiveAudio(false);
      setPermissionNote('Microphone blocked — allow mic access to talk, or tap Refresh.');
    }

    // 2. Optionally attach video track without affecting audio
    if (targetMode === 'video') {
      await enableVideoTrackOnExistingStream();
    } else {
      setHasLiveVideo(false);
    }

    // 3. Connect WebRTC peer mesh (even if mic was denied, we still receive remote audio!)
    startWebRtcMesh(streamRef.current);
  };

  const leaveCall = () => {
    stopMediaStream();
    setCallMode('idle');
    setPermissionNote(null);
  };

  const toggleMic = () => {
    const next = !micEnabled;
    setMicEnabled(next);
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = next;
      });
    }
  };

  const toggleCam = () => {
    if (!camEnabled) {
      void enableVideoTrackOnExistingStream();
      return;
    }
    setCamEnabled(false);
    if (streamRef.current) {
      streamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = false;
      });
    }
  };

  const handleRefreshCall = async () => {
    setAutoplayBlocked(false);
    setPlaybackRetryTick((t) => t + 1);

    // 1. Resume analyser audio context + unlock autoplay on every remote <audio> element
    if (analyserCtxRef.current?.state === 'suspended') {
      void analyserCtxRef.current.resume().catch(() => {});
    }
    audioElsRef.current.forEach((el) => {
      el.muted = false;
      el.volume = 1;
      if (el.srcObject) {
        void el.play().catch(() => setAutoplayBlocked(true));
      }
    });

    // 2. Retry mic if it was previously blocked
    if (!hasLiveAudio && typeof navigator.mediaDevices?.getUserMedia === 'function') {
      const recovered = await acquireAudioStream();
      if (recovered) {
        const audioTrack = recovered.getAudioTracks()[0];
        if (audioTrack) {
          if (!streamRef.current) streamRef.current = new MediaStream([audioTrack]);
          else streamRef.current.addTrack(audioTrack);
          setHasLiveAudio(true);
          meshRef.current?.updateLocalStream(streamRef.current);
          setPermissionNote('Microphone restored!');
          window.setTimeout(() => setPermissionNote(null), 2000);
        }
      }
    }

    // 3. Re-negotiate / restart ICE for any stalled online peers
    if (isOnline && meshRef.current && localUid) {
      const remoteHumanIds = participantsRef.current
        .filter((p) => !p.isBot && p.id !== localUid && p.online !== false)
        .map((p) => p.id);
      meshRef.current.reconnectAll(remoteHumanIds);
      setPermissionNote('Refreshed call audio & reconnecting peers...');
      window.setTimeout(() => setPermissionNote(null), 2200);
    } else {
      setPermissionNote('Audio playback refreshed.');
      window.setTimeout(() => setPermissionNote(null), 1600);
    }
  };

  const human =
    participants.find((p) => (localUid ? p.id === localUid : p.isHuman)) ?? participants[0];
  const others = participants.filter((p) => p.id !== human?.id);
  const emptySlotCount = Math.max(0, 4 - (human ? 1 : 0) - others.slice(0, 3).length);
  const anyPeerFailed = Object.values(remotePeers).some((p) => p.status === 'failed');
  const localLevel = audioLevels['__local__'] ?? 0;
  const localSpeaking = micEnabled && localLevel > 0.06;

  const statusMeta: Record<typeof callStatus, { label: string; dot: string; text: string }> = {
    idle: { label: 'Ready', dot: 'bg-slate-500', text: 'text-slate-400' },
    connecting: { label: 'Connecting...', dot: 'bg-amber-400 animate-pulse', text: 'text-amber-300' },
    live: { label: 'Live Audio', dot: 'bg-emerald-400', text: 'text-emerald-300' },
    'mic-blocked': { label: 'Mic Blocked', dot: 'bg-rose-400', text: 'text-rose-300' },
    'no-audio': { label: 'No Audio Detected', dot: 'bg-amber-400', text: 'text-amber-300' },
    'audio-blocked': { label: 'Tap to Unmute', dot: 'bg-amber-400 animate-pulse', text: 'text-amber-200' },
    offline: { label: 'Offline Preview', dot: 'bg-indigo-400', text: 'text-indigo-200' },
  };
  const activeBadge = statusMeta[callStatus];

  const handleEmptySeatClick = () => {
    if (onInviteOrAddBot) {
      onInviteOrAddBot();
    } else {
      navigator.clipboard?.writeText(roomCode).catch(() => {});
    }
  };

  const renderEmptySeatTile = (slotIdx: number) => (
    <button
      key={`empty-seat-${slotIdx}`}
      type="button"
      onClick={handleEmptySeatClick}
      className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#1E293B] bg-[#0B0F1A]/60 px-2 text-center transition hover:border-[#FBBF24]/55 hover:bg-[#131A2B]"
    >
      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#131A2B] text-[#FBBF24]">
        <UserPlus className="h-4 w-4" />
      </div>
      <span className="text-[10px] font-semibold text-slate-300 leading-tight">
        Invite / Add Bot
      </span>
    </button>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
        <span className="text-white font-semibold">ChaarYaar Room Call</span>
        <div className="flex items-center gap-2">
          {callMode !== 'idle' && (
            <span className={`inline-flex items-center gap-1 text-[10px] font-semibold ${activeBadge.text}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${activeBadge.dot}`} />
              {activeBadge.label}
            </span>
          )}
          <span className="font-mono tabular-nums text-[#14B8A6]">
            {Math.min(4, participants.length)}/4
          </span>
        </div>
      </div>

      {/* Mode Switcher — switches smoothly without killing active audio */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#0B0F1A]/80 border border-[#1E293B] p-1">
        <button
          type="button"
          onClick={() => void startOrSwitchCall('audio')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
            callMode === 'audio' ? 'bg-[#14B8A6]/20 text-[#2DD4BF]' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Phone className="h-3.5 w-3.5" />
          <span>Audio Call</span>
        </button>
        <button
          type="button"
          onClick={() => void startOrSwitchCall('video')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
            callMode === 'video' ? 'bg-[#6366F1]/25 text-[#A5B4FC]' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Video className="h-3.5 w-3.5" />
          <span>Video Call</span>
        </button>
      </div>

      {/* Idle: Show all 4 ChaarYaar seat slots + Call CTAs */}
      {callMode === 'idle' && (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            {participants.slice(0, 4).map((p) => (
              <div
                key={p.id}
                className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-xl bg-[#0B0F1A]/75 border border-[#1E293B] px-2 text-center"
              >
                <AvatarView avatarId={p.avatarId} name={p.name} size="sm" />
                <span className="max-w-full truncate text-[10px] font-semibold text-slate-200">
                  {p.id === human?.id ? `${p.name} (You)` : p.name}
                </span>
              </div>
            ))}
            {Array.from({ length: Math.max(0, 4 - participants.length) }).map((_, i) =>
              renderEmptySeatTile(i)
            )}
          </div>
          <p className="text-center text-[11px] text-slate-400">
            {isOnline
              ? `Low-latency voice & video ready for ${roomCode}.`
              : `Join ${roomCode} voice or video preview while playing.`}
          </p>
          <div className="flex w-full gap-2">
            <button
              type="button"
              onClick={() => void startOrSwitchCall('audio')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#14B8A6] px-3 py-2 text-xs font-bold text-[#0B0F1A] transition hover:bg-[#2DD4BF]"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>Join Audio</span>
            </button>
            <button
              type="button"
              onClick={() => void startOrSwitchCall('video')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#6366F1] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#818CF8]"
            >
              <Video className="h-3.5 w-3.5" />
              <span>Join Video</span>
            </button>
          </div>
        </div>
      )}

      {/* Active Call Tiles (always 4 slots) */}
      {callMode !== 'idle' && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {/* Local Human Tile — strictly muted={true} to prevent feedback echo */}
            {human && (
              <div
                className={`relative flex aspect-[4/3] flex-col items-center justify-center overflow-hidden rounded-xl bg-[#0B0F1A] ring-1 transition ${
                  localSpeaking
                    ? 'ring-[#14B8A6] shadow-[0_0_12px_rgba(20,184,166,0.45)]'
                    : 'ring-[#1E293B]'
                }`}
              >
                {callMode === 'video' && hasLiveVideo && camEnabled ? (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full -scale-x-100 object-cover"
                  />
                ) : (
                  <AvatarView
                    avatarId={human.avatarId}
                    name={human.name}
                    size="md"
                    speaking={localSpeaking}
                  />
                )}

                {/* Real live mic bar */}
                {micEnabled && hasLiveAudio && (
                  <div className="pointer-events-none absolute top-1.5 right-1.5 flex items-end gap-[2px] h-3">
                    {[0.5, 1, 0.72].map((mult, idx) => (
                      <span
                        key={idx}
                        className={`w-[3px] rounded-full transition-all duration-75 ${
                          localLevel > 0.05 ? 'bg-[#14B8A6]' : 'bg-white/20'
                        }`}
                        style={{ height: `${Math.max(20, Math.min(100, localLevel * 135 * mult))}%` }}
                      />
                    ))}
                  </div>
                )}

                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 to-transparent px-2 py-1 text-[10px] font-medium text-white">
                  <span className="truncate">{human.name} (You)</span>
                  {!micEnabled || !hasLiveAudio ? (
                    <MicOff className="h-3 w-3 text-[#FF5C8D] shrink-0" />
                  ) : null}
                </div>
              </div>
            )}

            {/* Remote Peers */}
            {others.slice(0, 3).map((peer) => {
              const lvl = audioLevels[peer.id] ?? 0;
              return (
                <RemoteVideoTile
                  key={peer.id}
                  peer={peer}
                  remoteState={remotePeers[peer.id]}
                  speaking={lvl > 0.06}
                  audioLevel={lvl}
                  playbackRetryTick={playbackRetryTick}
                  onAutoplayBlocked={handleAutoplayBlocked}
                  registerAudioEl={registerAudioEl}
                />
              );
            })}

            {/* Empty Seat Slots */}
            {Array.from({ length: emptySlotCount }).map((_, i) => renderEmptySeatTile(i))}
          </div>

          {autoplayBlocked && (
            <button
              type="button"
              onClick={() => void handleRefreshCall()}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#FBBF24] px-3 py-2 text-[11px] font-bold text-[#0B0F1A] transition hover:bg-[#FCD34D]"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Tap to Enable Call Audio</span>
            </button>
          )}

          {permissionNote && (
            <div className="rounded-lg bg-[#FBBF24]/10 px-2.5 py-2 text-[11px] text-amber-200 ring-1 ring-[#FBBF24]/25">
              {permissionNote}
            </div>
          )}

          {/* Active Call Controls */}
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={toggleMic}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition ${
                micEnabled && hasLiveAudio
                  ? 'bg-white/10 text-white hover:bg-white/20'
                  : 'bg-rose-500/25 text-rose-300'
              }`}
              aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
            >
              {micEnabled && hasLiveAudio ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            </button>
            {callMode === 'video' && (
              <button
                type="button"
                onClick={toggleCam}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition ${
                  camEnabled && hasLiveVideo
                    ? 'bg-white/10 text-white hover:bg-white/20'
                    : 'bg-rose-500/25 text-rose-300'
                }`}
                aria-label={camEnabled ? 'Turn camera off' : 'Turn camera on'}
              >
                {camEnabled && hasLiveVideo ? (
                  <Video className="h-4 w-4" />
                ) : (
                  <VideoOff className="h-4 w-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleRefreshCall()}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-[11px] font-semibold transition ${
                anyPeerFailed || autoplayBlocked || callStatus === 'no-audio'
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
              title="Refresh Call / Audio"
              aria-label="Refresh Call and Audio"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Refresh Audio</span>
            </button>
            <button
              type="button"
              onClick={leaveCall}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white transition hover:bg-rose-500"
            >
              <PhoneOff className="h-4 w-4" />
              <span>Leave</span>
            </button>
          </div>
        </>
      )}

      <p className="text-[10px] leading-relaxed text-slate-500">
        {isOnline
          ? `Low-latency WebRTC P2P active via /rooms/${roomId}/signals.`
          : 'Offline preview mode. Create or join an online room for live WebRTC peer calls.'}
      </p>
    </div>
  );
}
