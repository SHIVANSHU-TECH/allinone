import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff, Volume2 } from 'lucide-react';
import type { RoomParticipant } from '../../types/game';
import { createLocalSignalingAdapter, type CallMode } from '../../services/signalingService';
import { AvatarView } from '../ui/AvatarView';

interface CallPanelProps {
  roomCode: string;
  participants: RoomParticipant[];
}

export function CallPanel({ roomCode, participants }: CallPanelProps) {
  const [callMode, setCallMode] = useState<CallMode>('idle');
  const [micEnabled, setMicEnabled] = useState<boolean>(true);
  const [camEnabled, setCamEnabled] = useState<boolean>(true);
  const [permissionNote, setPermissionNote] = useState<string | null>(null);
  const [activeSpeakerId, setActiveSpeakerId] = useState<string | null>(null);
  const [hasLiveVideo, setHasLiveVideo] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const signalingRef = useRef(createLocalSignalingAdapter());

  const stopMediaStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setHasLiveVideo(false);
  }, []);

  // Connect signaling adapter cleanly for room lifecycle
  useEffect(() => {
    const adapter = signalingRef.current;
    const human = participants.find((p) => p.isHuman);
    void adapter.connect(roomCode, human?.id ?? 'local-user');
    return () => {
      stopMediaStream();
      void adapter.disconnect();
    };
  }, [participants, roomCode, stopMediaStream]);

  // Simulate natural active-speaker rings across room participants while connected
  useEffect(() => {
    if (callMode === 'idle') {
      setActiveSpeakerId(null);
      return;
    }
    const bots = participants.filter((p) => !p.isHuman);
    const interval = window.setInterval(() => {
      if (Math.random() < 0.35 && micEnabled) {
        const human = participants.find((p) => p.isHuman);
        setActiveSpeakerId(human?.id ?? null);
      } else if (bots.length > 0 && Math.random() < 0.72) {
        const pick = bots[Math.floor(Math.random() * bots.length)];
        setActiveSpeakerId(pick.id);
      } else {
        setActiveSpeakerId(null);
      }
    }, 1800);
    return () => window.clearInterval(interval);
  }, [callMode, micEnabled, participants]);

  // Attach live stream to video element whenever available
  useEffect(() => {
    if (videoRef.current && streamRef.current && hasLiveVideo) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [hasLiveVideo, camEnabled, callMode]);

  const startCall = async (targetMode: 'audio' | 'video') => {
    setPermissionNote(null);
    stopMediaStream();
    setCallMode(targetMode);
    setMicEnabled(true);
    setCamEnabled(targetMode === 'video');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPermissionNote('Media devices unavailable — using avatar fallback mode.');
      signalingRef.current.publishLocalMediaState({ mode: targetMode, micEnabled: false, camEnabled: false });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: targetMode === 'video' ? { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' } : false,
      });
      streamRef.current = stream;
      const videoTracks = stream.getVideoTracks();
      setHasLiveVideo(targetMode === 'video' && videoTracks.length > 0);
      if (videoRef.current && videoTracks.length > 0) {
        videoRef.current.srcObject = stream;
      }
      signalingRef.current.publishLocalMediaState({
        mode: targetMode,
        micEnabled: true,
        camEnabled: targetMode === 'video' && videoTracks.length > 0,
      });
    } catch {
      setHasLiveVideo(false);
      setPermissionNote('Camera/mic permission denied — switched to avatar card mode.');
      signalingRef.current.publishLocalMediaState({ mode: targetMode, micEnabled: false, camEnabled: false });
    }
  };

  const leaveCall = () => {
    stopMediaStream();
    setCallMode('idle');
    setPermissionNote(null);
    signalingRef.current.publishLocalMediaState({ mode: 'idle', micEnabled: false, camEnabled: false });
  };

  const toggleMic = () => {
    const next = !micEnabled;
    setMicEnabled(next);
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = next;
      });
    }
    signalingRef.current.publishLocalMediaState({ mode: callMode, micEnabled: next, camEnabled });
  };

  const toggleCam = () => {
    const next = !camEnabled;
    setCamEnabled(next);
    if (streamRef.current) {
      streamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = next;
      });
    }
    signalingRef.current.publishLocalMediaState({ mode: callMode, micEnabled, camEnabled: next });
  };

  const switchMode = (mode: 'audio' | 'video') => {
    if (mode === callMode) return;
    void startCall(mode);
  };

  const human = participants.find((p) => p.isHuman) ?? participants[0];
  const others = participants.filter((p) => p.id !== human?.id);

  return (
    <div className="flex flex-col gap-3">
      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/35 p-1">
        <button
          onClick={() => (callMode === 'idle' ? void startCall('audio') : switchMode('audio'))}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
            callMode === 'audio' ? 'bg-emerald-500/25 text-emerald-200' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Phone className="h-3.5 w-3.5" />
          <span>Audio Call</span>
        </button>
        <button
          onClick={() => (callMode === 'idle' ? void startCall('video') : switchMode('video'))}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
            callMode === 'video' ? 'bg-violet-500/25 text-violet-200' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Video className="h-3.5 w-3.5" />
          <span>Video Call</span>
        </button>
      </div>

      {/* Idle Prompt */}
      {callMode === 'idle' && (
        <div className="flex flex-col items-center gap-2.5 rounded-xl bg-white/[0.03] px-4 py-5 text-center">
          <div className="flex -space-x-2">
            {participants.slice(0, 4).map((p) => (
              <AvatarView key={p.id} avatarId={p.avatarId} name={p.name} size="sm" />
            ))}
          </div>
          <p className="text-xs text-slate-300">
            Jump into room <span className="font-mono text-amber-300">{roomCode}</span> voice or video chat while you play.
          </p>
          <div className="flex w-full gap-2 pt-1">
            <button
              onClick={() => void startCall('audio')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>Join Audio</span>
            </button>
            <button
              onClick={() => void startCall('video')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-500 px-3 py-2 text-xs font-bold text-white transition hover:bg-violet-400"
            >
              <Video className="h-3.5 w-3.5" />
              <span>Join Video</span>
            </button>
          </div>
        </div>
      )}

      {/* Active Call Tiles */}
      {callMode !== 'idle' && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {/* Local Human Tile */}
            <div
              className={`relative flex aspect-[4/3] flex-col items-center justify-center overflow-hidden rounded-xl bg-slate-900/90 ring-1 transition ${
                activeSpeakerId === human.id && micEnabled ? 'ring-emerald-400' : 'ring-white/10'
              }`}
            >
              {callMode === 'video' && hasLiveVideo && camEnabled ? (
                <video
                  ref={videoRef}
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
                  speaking={activeSpeakerId === human.id && micEnabled}
                />
              )}
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 to-transparent px-2 py-1 text-[10px] font-medium text-white">
                <span className="truncate">{human.name} (You)</span>
                {!micEnabled && <MicOff className="h-3 w-3 text-rose-400 shrink-0" />}
              </div>
            </div>

            {/* Other Participants */}
            {others.slice(0, 3).map((peer) => {
              const speaking = activeSpeakerId === peer.id;
              return (
                <div
                  key={peer.id}
                  className={`relative flex aspect-[4/3] flex-col items-center justify-center overflow-hidden rounded-xl bg-slate-900/80 ring-1 transition ${
                    speaking ? 'ring-emerald-400' : 'ring-white/10'
                  }`}
                >
                  <AvatarView avatarId={peer.avatarId} name={peer.name} size="md" speaking={speaking} />
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 to-transparent px-2 py-1 text-[10px] font-medium text-white">
                    <span className="truncate">{peer.name}</span>
                    {speaking && <Volume2 className="h-3 w-3 text-emerald-400 shrink-0" />}
                  </div>
                </div>
              );
            })}
          </div>

          {permissionNote && (
            <div className="rounded-lg bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200 ring-1 ring-amber-400/20">
              {permissionNote}
            </div>
          )}

          {/* Active Call Controls */}
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              onClick={toggleMic}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition ${
                micEnabled ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-rose-500/25 text-rose-300'
              }`}
              title={micEnabled ? 'Mute mic' : 'Unmute mic'}
              aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
            >
              {micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            </button>
            {callMode === 'video' && (
              <button
                onClick={toggleCam}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition ${
                  camEnabled ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-rose-500/25 text-rose-300'
                }`}
                title={camEnabled ? 'Turn camera off' : 'Turn camera on'}
                aria-label={camEnabled ? 'Turn camera off' : 'Turn camera on'}
              >
                {camEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
              </button>
            )}
            <button
              onClick={leaveCall}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white transition hover:bg-rose-500"
            >
              <PhoneOff className="h-4 w-4" />
              <span>Leave</span>
            </button>
          </div>
        </>
      )}

      <p className="text-[10px] leading-relaxed text-slate-500">
        Signaling ready: local loopback adapter active. Swap in WebRTC, LiveKit, or Agora via the signaling hook.
      </p>
    </div>
  );
}
