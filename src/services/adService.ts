import type { AdAnalyticsState } from '../types/game';
import { loadAdAnalytics, saveAdAnalytics } from './storageService';

/**
 * Modular AdService abstraction ready to connect to Google AdSense, AdMob,
 * or any rewarded/interstitial mediation SDK. Replace the mock modal triggers
 * in App.tsx with real SDK promise callbacks when deploying to production.
 */
export const AD_CONFIG = {
  REWARDED_COINS: 200,
  REWARDED_DURATION_SEC: 5,
  INTERSTITIAL_SKIP_SEC: 3,
  // Frequency cap: show an interstitial at most once every N completed matches AND after cooldown
  INTERSTITIAL_MATCH_INTERVAL: 2,
  INTERSTITIAL_COOLDOWN_MS: 90_000,
  SLOTS: {
    // Replace these placeholders with your real AdSense / AdMob unit IDs
    LOBBY_BANNER: 'ca-app-pub-XXXXXXXXXXXXXXXX/YYYYYYYYYY',
    REWARDED_VIDEO: 'ca-app-pub-XXXXXXXXXXXXXXXX/RRRRRRRRRR',
    INTERSTITIAL: 'ca-app-pub-XXXXXXXXXXXXXXXX/IIIIIIIIII',
  },
};

export interface AdRevenueBreakdown {
  rewardedUsd: number;
  interstitialUsd: number;
  bannerUsd: number;
  totalUsd: number;
  totalImpressions: number;
}

export const AdService = {
  getState(): AdAnalyticsState {
    return loadAdAnalytics();
  },

  recordBannerImpression(): AdAnalyticsState {
    const next = { ...this.getState() };
    next.bannerImpressions += 1;
    saveAdAnalytics(next);
    return next;
  },

  recordRewardedComplete(coinsGranted = AD_CONFIG.REWARDED_COINS): AdAnalyticsState {
    const next = { ...this.getState() };
    next.rewardedImpressions += 1;
    next.totalCoinsFromAds += coinsGranted;
    saveAdAnalytics(next);
    return next;
  },

  shouldShowInterstitialAfterMatch(): { show: boolean; state: AdAnalyticsState } {
    const next = { ...this.getState() };
    next.matchesSinceInterstitial += 1;
    const elapsed = Date.now() - next.lastInterstitialAt;
    const show =
      next.matchesSinceInterstitial >= AD_CONFIG.INTERSTITIAL_MATCH_INTERVAL &&
      elapsed >= AD_CONFIG.INTERSTITIAL_COOLDOWN_MS;
    saveAdAnalytics(next);
    return { show, state: next };
  },

  recordInterstitialShown(): AdAnalyticsState {
    const next = { ...this.getState() };
    next.interstitialImpressions += 1;
    next.matchesSinceInterstitial = 0;
    next.lastInterstitialAt = Date.now();
    saveAdAnalytics(next);
    return next;
  },

  updateEcpm(partial: Partial<Pick<AdAnalyticsState, 'rewardedEcpm' | 'interstitialEcpm' | 'bannerEcpm'>>): AdAnalyticsState {
    const next = { ...this.getState(), ...partial };
    saveAdAnalytics(next);
    return next;
  },

  resetAnalytics(): AdAnalyticsState {
    const next: AdAnalyticsState = {
      ...this.getState(),
      rewardedImpressions: 0,
      interstitialImpressions: 0,
      bannerImpressions: 0,
      totalCoinsFromAds: 0,
      matchesSinceInterstitial: 0,
      lastInterstitialAt: 0,
    };
    saveAdAnalytics(next);
    return next;
  },

  computeRevenue(state: AdAnalyticsState): AdRevenueBreakdown {
    const rewardedUsd = (state.rewardedImpressions / 1000) * state.rewardedEcpm;
    const interstitialUsd = (state.interstitialImpressions / 1000) * state.interstitialEcpm;
    const bannerUsd = (state.bannerImpressions / 1000) * state.bannerEcpm;
    return {
      rewardedUsd,
      interstitialUsd,
      bannerUsd,
      totalUsd: rewardedUsd + interstitialUsd + bannerUsd,
      totalImpressions: state.rewardedImpressions + state.interstitialImpressions + state.bannerImpressions,
    };
  },
};
