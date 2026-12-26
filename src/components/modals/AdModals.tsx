import { useEffect, useState } from 'react';
import { PlayCircle, X } from 'lucide-react';
import { AD_CONFIG } from '../../services/adService';
import { CycCoinIcon } from '../ui/CycCoinIcon';
import { Logo } from '../ui/Logo';

interface RewardedAdModalProps {
  open: boolean;
  onClaim: (coins: number) => void;
  onClose: () => void;
}

export function RewardedAdModal({ open, onClaim, onClose }: RewardedAdModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(AD_CONFIG.REWARDED_DURATION_SEC);

  useEffect(() => {
    if (!open) return;
    setSecondsLeft(AD_CONFIG.REWARDED_DURATION_SEC);
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  const ready = secondsLeft === 0;
  const pct = ((AD_CONFIG.REWARDED_DURATION_SEC - secondsLeft) / AD_CONFIG.REWARDED_DURATION_SEC) * 100;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
      <div className="w-full max-w-md rounded-2xl glass-card shadow-2xl overflow-hidden animate-pop-in">
        {/* Top bar — unskippable during countdown */}
        <div className="flex items-center justify-between border-b border-[#1E293B] px-5 py-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Logo variant="iconOnly" size="xs" />
            <span>ChaarYaar Sponsor Reward</span>
          </div>
          <span className="font-mono tabular-nums text-[#FBBF24]">
            {ready ? 'CYC Ready' : `Wait ${secondsLeft}s`}
          </span>
        </div>

        {/* Mock Sponsor Video Surface */}
        <div
          className="relative flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#6366F1]/25 via-[#131A2B] to-[#FF5C8D]/20 px-6 py-12 text-center"
          data-ad-slot={AD_CONFIG.SLOTS.REWARDED_VIDEO}
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0B0F1A]/80 border border-[#1E293B] shadow-xl">
            <CycCoinIcon className="h-9 w-9" />
          </div>
          <h3 className="font-display text-xl font-bold text-white">Free ChaarYaar Coins</h3>
          <p className="max-w-xs text-xs leading-relaxed text-slate-300">
            Sponsor video placeholder. Replace this slot with your live AdMob / AdSense rewarded unit ID to fund player CYC wallets.
          </p>
          <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-[#0B0F1A]">
            <div
              className="h-full bg-gradient-to-r from-[#FF5C8D] via-[#FBBF24] to-[#14B8A6] transition-all duration-1000 ease-linear"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Footer Claim Action */}
        <div className="flex items-center justify-between gap-3 border-t border-[#1E293B] p-4">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[#FBBF24] font-mono tabular-nums">
            <CycCoinIcon className="h-4 w-4" />
            <span>+{AD_CONFIG.REWARDED_COINS} CYC</span>
          </div>

          <div className="flex gap-2">
            {ready && (
              <button
                onClick={onClose}
                className="rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/15"
              >
                Close
              </button>
            )}
            <button
              disabled={!ready}
              onClick={() => onClaim(AD_CONFIG.REWARDED_COINS)}
              className={`rounded-xl px-5 py-2.5 text-xs font-bold transition ${
                ready
                  ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/25 hover:bg-emerald-400'
                  : 'bg-white/10 text-slate-500 cursor-not-allowed'
              }`}
            >
              {ready ? 'Claim Reward' : `Claim in ${secondsLeft}s`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface InterstitialAdModalProps {
  open: boolean;
  onContinue: () => void;
}

export function InterstitialAdModal({ open, onContinue }: InterstitialAdModalProps) {
  const [skipIn, setSkipIn] = useState(AD_CONFIG.INTERSTITIAL_SKIP_SEC);

  useEffect(() => {
    if (!open) return;
    setSkipIn(AD_CONFIG.INTERSTITIAL_SKIP_SEC);
    const id = window.setInterval(() => {
      setSkipIn((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
      <div className="w-full max-w-md rounded-2xl glass-card shadow-2xl overflow-hidden animate-pop-in">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3 text-xs text-slate-400">
          <span>Interstitial Break · Frequency Capped</span>
          <button
            disabled={skipIn > 0}
            onClick={onContinue}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 font-mono text-xs font-semibold transition ${
              skipIn === 0
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'bg-white/10 text-slate-400 cursor-not-allowed'
            }`}
          >
            {skipIn === 0 ? 'Skip Ad' : `Skip in ${skipIn}s`}
            {skipIn === 0 && <X className="h-3.5 w-3.5" />}
          </button>
        </div>

        <div
          className="flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-slate-900 via-emerald-950/70 to-slate-950 px-6 py-14 text-center"
          data-ad-slot={AD_CONFIG.SLOTS.INTERSTITIAL}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
            <PlayCircle className="h-8 w-8" />
          </div>
          <h3 className="font-display text-xl font-bold text-white">Club Lounge Headphones</h3>
          <p className="max-w-xs text-xs leading-relaxed text-slate-300">
            Sponsored transition placement between matches. Capped to keep gameplay smooth and uninterrupted.
          </p>
        </div>
      </div>
    </div>
  );
}

interface BannerAdSlotProps {
  onWatchRewarded: () => void;
}

export function BannerAdSlot({ onWatchRewarded }: BannerAdSlotProps) {
  return (
    <div
      className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E293B] bg-[#131A2B]/80 px-4 py-3 backdrop-blur-md"
      /* Google AdSense / AdMob Banner Integration Point:
         Paste your live <ins class="adsbygoogle" data-ad-client="..." data-ad-slot="..."></ins> here */
      data-ad-slot={AD_CONFIG.SLOTS.LOBBY_BANNER}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0B0F1A] border border-[#1E293B]">
          <CycCoinIcon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white truncate">Sponsored · Earn Free ChaarYaar Coins</div>
          <div className="font-mono text-[10px] text-slate-500 truncate">data-ad-slot=&quot;{AD_CONFIG.SLOTS.LOBBY_BANNER}&quot;</div>
        </div>
      </div>
      <button
        onClick={onWatchRewarded}
        className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-[#FBBF24]/15 border border-[#FBBF24]/30 px-3 py-1.5 text-xs font-semibold text-[#FBBF24] transition hover:bg-[#FBBF24]/25 whitespace-nowrap"
      >
        <CycCoinIcon className="h-3.5 w-3.5" />
        <span>+{AD_CONFIG.REWARDED_COINS} Free CYC</span>
      </button>
    </div>
  );
}
