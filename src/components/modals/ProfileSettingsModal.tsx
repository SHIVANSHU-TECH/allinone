import { useEffect, useState } from 'react';
import { BarChart3, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { AVATAR_PRESETS, type UserProfile } from '../../types/game';
import { AvatarView } from '../ui/AvatarView';

interface ProfileSettingsModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  onUpdateProfile: (partial: Partial<Pick<UserProfile, 'username' | 'avatarId' | 'sfxEnabled'>>) => void;
  onOpenAnalytics: () => void;
  onResetAll: () => void;
}

export function ProfileSettingsModal({
  open,
  onClose,
  profile,
  onUpdateProfile,
  onOpenAnalytics,
  onResetAll,
}: ProfileSettingsModalProps) {
  const [nameDraft, setNameDraft] = useState(profile.username);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (open) {
      setNameDraft(profile.username);
      setConfirmReset(false);
    }
  }, [open, profile.username]);

  if (!open) return null;

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameDraft.trim().slice(0, 18);
    if (cleaned) {
      onUpdateProfile({ username: cleaned });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md max-h-[88vh] flex flex-col rounded-2xl glass-card shadow-2xl animate-pop-in overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <h2 className="font-display text-lg font-bold text-white">Profile & Settings</h2>
          <button
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
          {/* Username Form */}
          <form onSubmit={handleSaveName} className="flex flex-col gap-2">
            <label htmlFor="profile-username" className="text-xs font-semibold text-slate-300">
              Display Username
            </label>
            <div className="flex gap-2">
              <input
                id="profile-username"
                type="text"
                maxLength={18}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                className="flex-1 rounded-xl bg-slate-950 px-3.5 py-2 text-sm text-white ring-1 ring-white/15 focus:outline-none focus:ring-amber-400"
              />
              <button
                type="submit"
                className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Save
              </button>
            </div>
          </form>

          {/* Avatar Picker */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-slate-300">Avatar Preset</span>
            <div className="grid grid-cols-6 gap-2">
              {AVATAR_PRESETS.map((av) => {
                const selected = profile.avatarId === av.id;
                return (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => onUpdateProfile({ avatarId: av.id })}
                    className={`flex items-center justify-center rounded-full p-0.5 transition ${
                      selected ? 'ring-2 ring-amber-400 scale-105' : 'opacity-75 hover:opacity-100'
                    }`}
                    title={av.label}
                  >
                    <AvatarView avatarId={av.id} size="sm" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-white/[0.04] p-3 text-center">
            <div>
              <div className="font-mono text-base font-bold text-amber-300 tabular-nums">
                {profile.coins.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400">Coins</div>
            </div>
            <div>
              <div className="font-mono text-base font-bold text-emerald-300 tabular-nums">{profile.totalWins}</div>
              <div className="text-[11px] text-slate-400">Wins</div>
            </div>
            <div>
              <div className="font-mono text-base font-bold text-white tabular-nums">{profile.totalMatches}</div>
              <div className="text-[11px] text-slate-400">Matches</div>
            </div>
          </div>

          {/* Audio SFX Toggle */}
          <button
            type="button"
            onClick={() => onUpdateProfile({ sfxEnabled: !profile.sfxEnabled })}
            className="flex items-center justify-between rounded-xl bg-white/[0.04] px-4 py-3 text-left transition hover:bg-white/[0.08]"
          >
            <div className="flex items-center gap-3">
              {profile.sfxEnabled ? (
                <Volume2 className="h-4 w-4 text-emerald-400" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-500" />
              )}
              <div>
                <div className="text-sm font-semibold text-white">Game Sound Effects</div>
                <div className="text-xs text-slate-400">Dice rolls, card snaps, chip clinks & win chimes</div>
              </div>
            </div>
            <span className={`text-xs font-bold ${profile.sfxEnabled ? 'text-emerald-400' : 'text-slate-500'}`}>
              {profile.sfxEnabled ? 'On' : 'Off'}
            </span>
          </button>

          {/* Admin Ad Revenue Analytics Toggle */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAnalytics();
            }}
            className="flex items-center justify-between rounded-xl bg-violet-500/15 px-4 py-3 text-left ring-1 ring-violet-400/25 transition hover:bg-violet-500/25"
          >
            <div className="flex items-center gap-3">
              <BarChart3 className="h-4 w-4 text-violet-300" />
              <div>
                <div className="text-sm font-semibold text-white">Ad Revenue Analytics</div>
                <div className="text-xs text-violet-200/75">Admin view · Impressions, coins granted & eCPM</div>
              </div>
            </div>
          </button>

          {/* Recent History */}
          {profile.history.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-slate-300">Recent Matches</span>
              <div className="flex max-h-36 flex-col gap-1.5 overflow-y-auto pr-1">
                {profile.history.slice(0, 6).map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-200">{m.gameName}</div>
                      <div className="truncate text-[10px] text-slate-400">{m.summary}</div>
                    </div>
                    <span className={`shrink-0 font-mono font-bold tabular-nums ${m.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {m.delta >= 0 ? `+${m.delta}` : m.delta}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Reset */}
          <div className="border-t border-white/10 pt-3">
            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-rose-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset local profile & wallet</span>
              </button>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-rose-500/15 px-3 py-2">
                <span className="text-xs text-rose-200">Reset all local progress?</span>
                <div className="flex gap-2">
                  <button onClick={() => setConfirmReset(false)} className="text-xs text-slate-300 hover:text-white">
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      setConfirmReset(false);
                      onResetAll();
                      onClose();
                    }}
                    className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-rose-500"
                  >
                    Reset
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
