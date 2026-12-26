import { BarChart3, Coins, RotateCcw, TrendingUp, X } from 'lucide-react';
import type { AdAnalyticsState } from '../../types/game';
import { AdService } from '../../services/adService';

interface AdAnalyticsDrawerProps {
  open: boolean;
  onClose: () => void;
  analytics: AdAnalyticsState;
  onUpdateEcpm: (partial: Partial<Pick<AdAnalyticsState, 'rewardedEcpm' | 'interstitialEcpm' | 'bannerEcpm'>>) => void;
  onResetAnalytics: () => void;
}

export function AdAnalyticsDrawer({
  open,
  onClose,
  analytics,
  onUpdateEcpm,
  onResetAnalytics,
}: AdAnalyticsDrawerProps) {
  if (!open) return null;

  const revenue = AdService.computeRevenue(analytics);

  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-black/65 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-sm flex-col glass-panel border-l border-white/15 shadow-2xl animate-pop-in">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white leading-tight">Ad Revenue Tracker</h2>
              <p className="text-[11px] text-slate-400">Admin analytics & eCPM simulator</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Close analytics drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
          {/* Headline KPI */}
          <div className="rounded-2xl bg-gradient-to-br from-emerald-950/60 via-slate-900 to-violet-950/60 p-4 ring-1 ring-emerald-400/25">
            <div className="flex items-center gap-1.5 text-xs text-emerald-200/80">
              <TrendingUp className="h-3.5 w-3.5" />
              <span>Estimated Total Revenue</span>
            </div>
            <div className="mt-1 font-mono text-3xl font-bold text-white tabular-nums">
              ${revenue.totalUsd.toFixed(4)}
            </div>
            <div className="mt-2 flex items-center gap-3 text-xs text-slate-300 font-mono tabular-nums">
              <span>{revenue.totalImpressions} impressions</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Coins className="h-3 w-3" />
                {analytics.totalCoinsFromAds.toLocaleString()} coins issued
              </span>
            </div>
          </div>

          {/* Breakdown Table */}
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold text-slate-300">Impressions by Ad Format</h3>
            <div className="rounded-xl bg-white/[0.03] divide-y divide-white/10 ring-1 ring-white/10">
              {(
                [
                  {
                    label: 'Rewarded Video',
                    impr: analytics.rewardedImpressions,
                    usd: revenue.rewardedUsd,
                    ecpmKey: 'rewardedEcpm' as const,
                    ecpmVal: analytics.rewardedEcpm,
                  },
                  {
                    label: 'Interstitial',
                    impr: analytics.interstitialImpressions,
                    usd: revenue.interstitialUsd,
                    ecpmKey: 'interstitialEcpm' as const,
                    ecpmVal: analytics.interstitialEcpm,
                  },
                  {
                    label: 'Lobby Banner',
                    impr: analytics.bannerImpressions,
                    usd: revenue.bannerUsd,
                    ecpmKey: 'bannerEcpm' as const,
                    ecpmVal: analytics.bannerEcpm,
                  },
                ] as const
              ).map((row) => (
                <div key={row.label} className="flex flex-col gap-2 p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">{row.label}</span>
                    <span className="font-mono font-bold text-emerald-300 tabular-nums">${row.usd.toFixed(4)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="font-mono tabular-nums">{row.impr} views</span>
                    <label className="flex items-center gap-1.5">
                      <span>eCPM $</span>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={row.ecpmVal}
                        onChange={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          onUpdateEcpm({ [row.ecpmKey]: v });
                        }}
                        className="w-16 rounded bg-slate-950 px-1.5 py-0.5 text-right font-mono text-white ring-1 ring-white/15 focus:outline-none focus:ring-amber-400"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={onResetAnalytics}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/5 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Simulated Counters</span>
          </button>
        </div>
      </div>
    </div>
  );
}
