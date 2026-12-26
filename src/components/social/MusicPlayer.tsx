import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Headphones,
  Link2,
  Music2,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Users,
  Volume2,
} from 'lucide-react';
import type { PlaylistTrack } from '../../types/game';
import { soundEngine } from '../../services/soundService';
import {
  subscribeMusicState,
  updateMusicState,
  type SyncedMusicState,
} from '../../services/roomService';
import {
  BUILTIN_TRACKS,
  loadCustomTracks,
  loadMusicPrefs,
  saveCustomTracks,
  saveMusicPrefs,
} from '../../services/storageService';

interface MusicPlayerProps {
  roomCode: string;
  isOnline?: boolean;
  roomId?: string;
  localUid?: string;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function MusicPlayer({ roomCode, isOnline = false, roomId, localUid }: MusicPlayerProps) {
  const [tracks, setTracks] = useState<PlaylistTrack[]>(() => [...BUILTIN_TRACKS, ...loadCustomTracks()]);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [progressSec, setProgressSec] = useState<number>(0);
  const [durationSec, setDurationSec] = useState<number>(BUILTIN_TRACKS[0].durationSec);
  const initialPrefs = useRef(loadMusicPrefs());
  const [volume, setVolume] = useState<number>(initialPrefs.current.volume);
  const [mode, setMode] = useState<'solo' | 'sync'>(initialPrefs.current.mode);

  const [showAdd, setShowAdd] = useState<boolean>(false);
  const [urlInput, setUrlInput] = useState<string>('');
  const [titleInput, setTitleInput] = useState<string>('');
  const [urlError, setUrlError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isRemoteApplyingRef = useRef(false);

  const activeTrack = tracks[currentIdx] ?? tracks[0];

  const broadcastMusic = useCallback(
    (track: PlaylistTrack, isPlaying: boolean, timestamp: number) => {
      if (!isOnline || !roomId || mode !== 'sync' || isRemoteApplyingRef.current) return;
      const payload: SyncedMusicState = {
        trackId: track.id,
        trackUrl: track.url ?? `synth://${track.synthPatternId ?? 'midnight-groove'}`,
        trackTitle: track.title,
        isPlaying,
        timestamp: Math.max(0, Math.floor(timestamp)),
        updatedAt: Date.now(),
        updatedBy: localUid ?? 'local',
      };
      void updateMusicState(roomId, payload);
    },
    [isOnline, roomId, mode, localUid]
  );

  // Subscribe to `/rooms/{roomId}/musicState` when Sync with Room is enabled
  useEffect(() => {
    if (!isOnline || !roomId || mode !== 'sync') return;
    const unsub = subscribeMusicState(roomId, (state) => {
      if (!state || state.updatedBy === localUid) return;
      isRemoteApplyingRef.current = true;
      setTracks((currTracks) => {
        let idx = currTracks.findIndex((t) => t.id === state.trackId || (t.url && t.url === state.trackUrl));
        let nextList = currTracks;
        if (idx === -1 && state.trackUrl.startsWith('http')) {
          const remoteTrack: PlaylistTrack = {
            id: state.trackId || `remote-${Date.now()}`,
            title: state.trackTitle || 'Room Track',
            artist: 'Shared in Room',
            durationSec: 180,
            source: 'url',
            url: state.trackUrl,
            isCustom: true,
          };
          nextList = [...currTracks, remoteTrack];
          idx = nextList.length - 1;
        }
        if (idx >= 0) setCurrentIdx(idx);
        return nextList;
      });
      const elapsedSec = state.isPlaying ? Math.max(0, (Date.now() - state.updatedAt) / 1000) : 0;
      setProgressSec(Math.max(0, state.timestamp + elapsedSec));
      setPlaying(state.isPlaying);
      window.setTimeout(() => {
        isRemoteApplyingRef.current = false;
      }, 250);
    });
    return unsub;
  }, [isOnline, roomId, mode, localUid]);

  useEffect(() => {
    saveMusicPrefs({ volume, mode });
    soundEngine.setMusicVolume(volume);
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume, mode]);

  useEffect(() => {
    return () => {
      soundEngine.stopSynthMusic();
    };
  }, []);

  useEffect(() => {
    soundEngine.stopSynthMusic();
    const audioEl = audioRef.current;

    if (!playing) {
      audioEl?.pause();
      return;
    }

    if (activeTrack.source === 'synth' && activeTrack.synthPatternId) {
      audioEl?.pause();
      soundEngine.startSynthMusic(activeTrack.synthPatternId, volume);
      setDurationSec(activeTrack.durationSec);
    } else if (activeTrack.url && audioEl) {
      audioEl.src = activeTrack.url;
      audioEl.volume = volume;
      audioEl.currentTime = Math.min(
        progressSec,
        Number.isFinite(audioEl.duration) ? audioEl.duration : progressSec
      );
      void audioEl.play().catch(() => {
        setUrlError('Could not play audio URL. Check format or CORS permissions.');
        setPlaying(false);
      });
    } else {
      setUrlError('Please re-upload this local file for the current session.');
      setPlaying(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, currentIdx, activeTrack.id]);

  useEffect(() => {
    if (!playing || activeTrack.source !== 'synth') return;
    const id = window.setInterval(() => {
      setProgressSec((prev) => {
        if (prev + 1 >= activeTrack.durationSec) {
          const nextIdx = (currentIdx + 1) % tracks.length;
          setCurrentIdx(nextIdx);
          broadcastMusic(tracks[nextIdx], true, 0);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeTrack.durationSec, activeTrack.source, playing, tracks, currentIdx, broadcastMusic]);

  const handleSelectTrack = (idx: number) => {
    setUrlError(null);
    setCurrentIdx(idx);
    setProgressSec(0);
    setDurationSec(tracks[idx].durationSec || 120);
    setPlaying(true);
    broadcastMusic(tracks[idx], true, 0);
  };

  const handleTogglePlay = () => {
    setUrlError(null);
    const next = !playing;
    setPlaying(next);
    broadcastMusic(activeTrack, next, progressSec);
  };

  const handlePrev = () => {
    handleSelectTrack((currentIdx - 1 + tracks.length) % tracks.length);
  };

  const handleNext = () => {
    handleSelectTrack((currentIdx + 1) % tracks.length);
  };

  const handleScrub = (val: number) => {
    setProgressSec(val);
    if (activeTrack.source !== 'synth' && audioRef.current) {
      audioRef.current.currentTime = val;
    }
    broadcastMusic(activeTrack, playing, val);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUrlError(null);
    const objectUrl = URL.createObjectURL(file);
    const cleanTitle = file.name.replace(/\.(mp3|wav|ogg|m4a)$/i, '');
    const newTrack: PlaylistTrack = {
      id: `file-${Date.now()}`,
      title: cleanTitle || 'Local Track',
      artist: 'Uploaded Audio',
      durationSec: 180,
      source: 'file',
      url: objectUrl,
      isCustom: true,
    };
    const nextTracks = [...tracks, newTrack];
    setTracks(nextTracks);
    saveCustomTracks(nextTracks);
    setCurrentIdx(nextTracks.length - 1);
    setProgressSec(0);
    setPlaying(true);
    e.target.value = '';
    setShowAdd(false);
  };

  const handleAddUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) {
      setUrlError('Enter a valid http:// or https:// audio stream URL.');
      return;
    }
    setUrlError(null);
    const newTrack: PlaylistTrack = {
      id: `url-${Date.now()}`,
      title: titleInput.trim() || 'Custom Stream',
      artist: 'Audio URL',
      durationSec: 180,
      source: 'url',
      url: trimmed,
      isCustom: true,
    };
    const nextTracks = [...tracks, newTrack];
    setTracks(nextTracks);
    saveCustomTracks(nextTracks);
    setUrlInput('');
    setTitleInput('');
    setShowAdd(false);
    setCurrentIdx(nextTracks.length - 1);
    setProgressSec(0);
    setPlaying(true);
    broadcastMusic(newTrack, true, 0);
  };

  const handleRemoveTrack = (id: string) => {
    const idxToRemove = tracks.findIndex((t) => t.id === id);
    if (idxToRemove === -1) return;
    const nextTracks = tracks.filter((t) => t.id !== id);
    setTracks(nextTracks);
    saveCustomTracks(nextTracks);
    if (currentIdx >= nextTracks.length) {
      setCurrentIdx(0);
      setProgressSec(0);
    } else if (idxToRemove === currentIdx) {
      setPlaying(false);
      setProgressSec(0);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (activeTrack.source !== 'synth') {
            setProgressSec(el.currentTime);
            if (Number.isFinite(el.duration) && el.duration > 0) {
              setDurationSec(el.duration);
            }
          }
        }}
        onEnded={() => handleNext()}
      />

      <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
        <span className="text-white font-semibold">ChaarYaar Room Music</span>
        <span className="font-mono text-[#FF5C8D]">{mode === 'sync' ? 'Synced' : 'Solo'}</span>
      </div>

      {/* Solo vs Sync Toggle */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#0B0F1A]/80 border border-[#1E293B] p-1">
        <button
          onClick={() => setMode('solo')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
            mode === 'solo' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Headphones className="h-3.5 w-3.5" />
          <span>Listen Solo</span>
        </button>
        <button
          onClick={() => setMode('sync')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
            mode === 'sync' ? 'bg-[#FF5C8D]/20 text-[#FF5C8D]' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>Sync with Room</span>
        </button>
      </div>

      {/* Now Playing Card */}
      <div className="rounded-xl bg-gradient-to-br from-[#6366F1]/25 via-[#131A2B] to-[#0B0F1A] p-3.5 border border-[#1E293B]">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FF5C8D]/15 text-[#FF5C8D]">
            <Music2 className={`h-5 w-5 ${playing ? 'animate-pulse' : ''}`} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold text-white">{activeTrack.title}</div>
            <div className="truncate text-[11px] text-slate-400">
              {activeTrack.artist}
              <span aria-hidden="true"> · </span>
              <span>{mode === 'sync' ? `${isOnline ? 'Live Sync' : 'Local Sync'} · ${roomCode}` : 'Solo'}</span>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-1">
          <input
            type="range"
            min={0}
            max={Math.max(1, Math.floor(durationSec))}
            value={Math.min(progressSec, durationSec)}
            onChange={(e) => handleScrub(Number(e.target.value))}
            aria-label="Track progress"
            className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-amber-400"
          />
          <div className="flex justify-between font-mono text-[10px] text-slate-400 tabular-nums">
            <span>{formatTime(progressSec)}</span>
            <span>{formatTime(durationSec)}</span>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              onClick={handlePrev}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-slate-200 transition hover:bg-white/15"
              aria-label="Previous track"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              onClick={handleTogglePlay}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400"
              aria-label={playing ? 'Pause music' : 'Play music'}
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-[1px]" />}
            </button>
            <button
              onClick={handleNext}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-slate-200 transition hover:bg-white/15"
              aria-label="Next track"
            >
              <SkipForward className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 w-24">
            <Volume2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Music volume"
              className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-violet-400"
            />
          </div>
        </div>
      </div>

      {urlError && (
        <div className="rounded-lg bg-rose-500/15 px-2.5 py-2 text-[11px] text-rose-200 ring-1 ring-rose-400/25">
          {urlError}
        </div>
      )}

      <div className="flex items-center justify-between px-0.5">
        <span className="text-xs font-semibold text-slate-300">Playlist ({tracks.length})</span>
        <button
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 transition hover:text-amber-200"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{showAdd ? 'Close' : 'Add Track'}</span>
        </button>
      </div>

      {showAdd && (
        <div className="flex flex-col gap-2.5 rounded-xl bg-white/[0.04] p-3 ring-1 ring-white/10">
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp3,.wav,.ogg,.m4a,audio/*"
            className="hidden"
            onChange={handleFileUpload}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/15"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload .mp3 / .wav File</span>
          </button>

          <form onSubmit={handleAddUrl} className="flex flex-col gap-2 border-t border-white/10 pt-2">
            <input
              type="text"
              placeholder="Track title (optional)"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              className="w-full rounded-lg bg-slate-950/80 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 ring-1 ring-white/10 focus:outline-none focus:ring-amber-400"
            />
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <Link2 className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="url"
                  placeholder="https://...audio.mp3"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  className="w-full rounded-lg bg-slate-950/80 py-1.5 pl-8 pr-2 text-xs text-white placeholder-slate-500 ring-1 ring-white/10 focus:outline-none focus:ring-amber-400"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400 shrink-0"
              >
                Add
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="flex max-h-48 flex-col gap-1 overflow-y-auto pr-0.5">
        {tracks.map((track, idx) => {
          const isCurr = idx === currentIdx;
          return (
            <div
              key={track.id}
              className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 transition ${
                isCurr ? 'bg-violet-500/20 text-white ring-1 ring-violet-400/35' : 'bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]'
              }`}
            >
              <button
                type="button"
                onClick={() => handleSelectTrack(idx)}
                className="flex min-w-0 flex-1 flex-col text-left"
              >
                <span className="truncate text-xs font-semibold">{track.title}</span>
                <span className="truncate text-[10px] text-slate-400">
                  {track.fileMissingOnReload ? 'Re-upload local file to play' : track.artist}
                </span>
              </button>
              {track.isCustom && (
                <button
                  type="button"
                  onClick={() => handleRemoveTrack(track.id)}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-500 transition hover:bg-rose-500/20 hover:text-rose-300"
                  aria-label={`Remove ${track.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
