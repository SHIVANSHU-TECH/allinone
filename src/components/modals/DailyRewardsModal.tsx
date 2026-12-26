import { useState } from 'react';
import { CalendarCheck, Check, Gift, Sparkles, X } from 'lucide-react';
import { getTodayKey, getYesterdayKey } from '../../services/storageService';
import { soundEngine } from '../../services/soundService';
import type { UserProfile } from '../../types/game';
import { CycCoinIcon } from '../ui/CycCoinIcon';

interface DailyRewardsModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  onSpinWin: (coins: number, todayKey: string) => void;
  onClaimStreak: (coins: number, nextDay: number, todayKey: string) => void;
}

const WHEEL_SLICES = [
  { label: '100', coins: 100, color: '#131A2B' },
  { label: '250', coins: 250, color: '#0F766E' },
  { label: '150', coins: 150, color: '#4338CA' },
  { label: '500', coins: 500, color: '#B45309' },
  { label: '200', coins: 200, color: '#BE185D' },
  { label: '750', coins: 750, color: '#4F46E5' },
  { label: '300', coins: 300, color: '#0D9488' },
  { label: '1000', coins: 1000, color: '#D97706' },
];

const STREAK_REWARDS = [100, 150, 225, 325, 450, 600, 1000];

export function DailyRewardsModal({ open, onClose, profile, onSpinWin, onClaimStreak }: DailyRewardsModalProps) {
  const [tab, setTab] = useState<'wheel' | 'streak'>('wheel');
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [spinPrize, setSpinPrize] = useState<number | null>(null);

  if (!open) return null;

  const todayKey = getTodayKey();
  const yesterdayKey = getYesterdayKey();
  const canSpinToday = profile.lastSpinDate !== todayKey;

  const streakAlreadyClaimed = profile.lastStreakClaimDate === todayKey;
  const effectiveStreakDay =
    profile.lastStreakClaimDate === todayKey
      ? profile.streakDay
      : profile.lastStreakClaimDate === yesterdayKey
      ? profile.streakDay % 7
      : 0;

  const handleSpin = () => {
    if (!canSpinToday || spinning) return;
    setSpinning(true);
    setSpinPrize(null);
    const sliceCount = WHEEL_SLICES.length;
    const winnerIdx = Math.floor(Math.random() * sliceCount);
    const sliceAngle = 360 / sliceCount;
    // Pointer is at top (0 deg). Center of slice i starts at i * sliceAngle.
    // We want rotation so slice center lands at 0 deg (top): target = 360 - (winnerIdx + 0.5) * sliceAngle
    const landingAngle = 360 - (winnerIdx + 0.5) * sliceAngle;
    const spins = 5 * 360;
    const nextRot = rotation + spins + ((landingAngle - (rotation % 360) + 360) % 360);
    setRotation(nextRot);

    let tickCount = 0;
    const tickTimer = window.setInterval(() => {
      soundEngine.sfxTick();
      tickCount += 1;
      if (tickCount >= 18) window.clearInterval(tickTimer);
    }, 180);

    window.setTimeout(() => {
      window.clearInterval(tickTimer);
      const prize = WHEEL_SLICES[winnerIdx].coins;
      setSpinning(false);
      setSpinPrize(prize);
      soundEngine.sfxWin();
      onSpinWin(prize, todayKey);
    }, 3600);
  };

  const handleClaimDaily = () => {
    if (streakAlreadyClaimed) return;
    const reward = STREAK_REWARDS[effectiveStreakDay] ?? 100;
    soundEngine.sfxWin();
    onClaimStreak(reward, (effectiveStreakDay + 1) % 7, todayKey);
  };

  const sliceAngle = 360 / WHEEL_SLICES.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl glass-card shadow-2xl animate-pop-in overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <Gift className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-tight">ChaarYaar Daily Bonus</h2>
              <p className="text-xs text-slate-400">Free CYC spin wheel &amp; 7-day login streak</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Close rewards modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="grid grid-cols-2 border-b border-white/10 bg-black/20">
          <button
            onClick={() => setTab('wheel')}
            className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold border-b-2 transition ${
              tab === 'wheel'
                ? 'border-amber-400 text-amber-300 bg-amber-500/5'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Spin Wheel</span>
          </button>
          <button
            onClick={() => setTab('streak')}
            className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold border-b-2 transition ${
              tab === 'streak'
                ? 'border-emerald-400 text-emerald-300 bg-emerald-500/5'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <CalendarCheck className="h-3.5 w-3.5" />
            <span>7-Day Streak</span>
          </button>
        </div>

        <div className="p-5">
          {tab === 'wheel' ? (
            <div className="flex flex-col items-center gap-4">
              <div className="relative h-64 w-64">
                {/* Pointer Triangle */}
                <div className="absolute -top-2.5 left-1/2 z-20 h-0 w-0 -translate-x-1/2 border-l-[10px] border-r-[10px] border-t-[16px] border-l-transparent border-r-transparent border-t-amber-400 drop-shadow-md" />

                <svg
                  viewBox="0 0 200 200"
                  className="h-full w-full rounded-full border-4 border-amber-400/50 shadow-2xl"
                  style={{
                    transform: `rotate(${rotation}deg)`,
                    transition: spinning ? 'transform 3.5s cubic-bezier(0.14, 0.85, 0.2, 1)' : 'none',
                  }}
                >
                  {WHEEL_SLICES.map((slice, i) => {
                    const start = (i * sliceAngle - 90) * (Math.PI / 180);
                    const end = ((i + 1) * sliceAngle - 90) * (Math.PI / 180);
                    const x1 = 100 + 96 * Math.cos(start);
                    const y1 = 100 + 96 * Math.sin(start);
                    const x2 = 100 + 96 * Math.cos(end);
                    const y2 = 100 + 96 * Math.sin(end);
                    const mid = ((i + 0.5) * sliceAngle - 90) * (Math.PI / 180);
                    const tx = 100 + 62 * Math.cos(mid);
                    const ty = 100 + 62 * Math.sin(mid);
                    const textRot = (i + 0.5) * sliceAngle;
                    return (
                      <g key={i}>
                        <path
                          d={`M100,100 L${x1},${y1} A96,96 0 0,1 ${x2},${y2} Z`}
                          fill={slice.color}
                          stroke="rgba(255,255,255,0.16)"
                          strokeWidth="1"
                        />
                        <text
                          x={tx}
                          y={ty}
                          fill="#fef3c7"
                          fontSize="12"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                          textAnchor="middle"
                          dominantBaseline="middle"
                          transform={`rotate(${textRot}, ${tx}, ${ty})`}
                        >
                          {slice.label}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="100" cy="100" r="18" fill="#0B0F1A" stroke="#FBBF24" strokeWidth="3" />
                  <path d="M97 94L106 100L97 106V94Z" fill="#FFFFFF" />
                </svg>
              </div>

              {spinPrize !== null && (
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#14B8A6]/15 px-4 py-2 text-sm font-semibold text-[#2DD4BF] ring-1 ring-[#14B8A6]/35 animate-pop-in">
                  <CycCoinIcon className="h-4 w-4" />
                  <span>You won +{spinPrize.toLocaleString()} CYC!</span>
                </div>
              )}

              <button
                onClick={handleSpin}
                disabled={!canSpinToday || spinning}
                className={`w-full rounded-xl py-3 text-sm font-bold transition ${
                  canSpinToday && !spinning
                    ? 'bg-[#FBBF24] text-[#0B0F1A] shadow-lg shadow-amber-500/20 hover:bg-[#FCD34D]'
                    : 'bg-white/10 text-slate-400 cursor-not-allowed'
                }`}
              >
                {spinning ? 'Spinning...' : canSpinToday ? 'Spin for Free CYC' : 'Come Back Tomorrow'}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-4 gap-2">
                {STREAK_REWARDS.map((amount, idx) => {
                  const claimed = streakAlreadyClaimed
                    ? idx < (effectiveStreakDay === 0 ? 7 : effectiveStreakDay)
                    : idx < effectiveStreakDay;
                  const isToday = !streakAlreadyClaimed && idx === effectiveStreakDay;
                  const isGrand = idx === 6;
                  return (
                    <div
                      key={idx}
                      className={`flex flex-col items-center justify-center rounded-xl p-2.5 text-center ring-1 transition ${
                        isGrand ? 'col-span-2' : ''
                      } ${
                        claimed
                          ? 'bg-[#14B8A6]/15 ring-[#14B8A6]/45 text-teal-200'
                          : isToday
                          ? 'bg-[#FBBF24]/20 ring-[#FBBF24] text-amber-100'
                          : 'bg-[#0B0F1A]/60 ring-[#1E293B] text-slate-400'
                      }`}
                    >
                      <span className="text-[10px] font-medium">Day {idx + 1}</span>
                      <div className="mt-1 flex items-center gap-1 font-mono text-xs font-bold tabular-nums">
                        {claimed ? <Check className="h-3.5 w-3.5 text-[#2DD4BF]" /> : <CycCoinIcon className="h-3.5 w-3.5" />}
                        <span>{amount}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                onClick={handleClaimDaily}
                disabled={streakAlreadyClaimed}
                className={`w-full rounded-xl py-3 text-sm font-bold transition ${
                  !streakAlreadyClaimed
                    ? 'bg-[#14B8A6] text-[#0B0F1A] shadow-lg shadow-teal-500/20 hover:bg-[#2DD4BF]'
                    : 'bg-white/10 text-slate-400 cursor-not-allowed'
                }`}
              >
                {!streakAlreadyClaimed
                  ? `Claim Day ${effectiveStreakDay + 1} (+${STREAK_REWARDS[effectiveStreakDay]} CYC)`
                  : 'Today’s Streak Bonus Claimed'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
