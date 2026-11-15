import React, { useEffect, useState } from 'react';
import { User, ViewMode } from '../types';
import {
  BannerAdLoadResult,
  canShowAdsOnView,
  canUserSeeAds,
  hideOptionalBannerAd,
  loadOptionalBannerAd,
  useRemoteAdMobConfig,
} from '../services/admobService';

interface AdMobBannerSlotProps {
  user: User;
  currentView: ViewMode;
  hasEditingProperty?: boolean;
  adsEnabled?: boolean;
  isOnline?: boolean;
}

/**
 * Optional Google AdMob Banner Ad Slot.
 * - Remotely controlled via Owner Advertisement Manager (`banner_ads_enabled` & `production_ads_enabled`).
 * - Disabled by default (`false`).
 * - Never renders on Login, Registration, Add Property, Edit Property, or Owner Console screens.
 * - Immediately tears down if Master Switch or Banner Ads are switched OFF remotely.
 */
export const AdMobBannerSlot: React.FC<AdMobBannerSlotProps> = ({
  user,
  currentView,
  hasEditingProperty = false,
  adsEnabled = true,
  isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true,
}) => {
  const remoteState = useRemoteAdMobConfig();
  const effectiveAdsEnabled = adsEnabled && (remoteState.status === 'ready' ? remoteState.adsEnabled : adsEnabled);

  const allowed =
    canUserSeeAds(user, effectiveAdsEnabled) &&
    canShowAdsOnView(currentView, hasEditingProperty) &&
    remoteState.status !== 'failed';

  const [bannerResult, setBannerResult] = useState<BannerAdLoadResult | null>(null);

  useEffect(() => {
    let active = true;

    if (!allowed || !isOnline || !remoteState.config.banner_ads_enabled) {
      setBannerResult(null);
      hideOptionalBannerAd();
      return;
    }

    loadOptionalBannerAd({
      isOnline,
      remoteConfigOverride: remoteState.config,
      remoteFailedOverride: remoteState.status === 'failed',
    })
      .then((res) => {
        if (active) setBannerResult(res);
      })
      .catch(() => {
        if (active) setBannerResult({ status: 'failed' });
      });

    return () => {
      active = false;
      hideOptionalBannerAd();
    };
  }, [
    allowed,
    isOnline,
    currentView,
    remoteState.status,
    remoteState.config.production_ads_enabled,
    remoteState.config.banner_ads_enabled,
    remoteState.config.banner_ad_unit_id,
  ]);

  if (!allowed || !isOnline || !bannerResult || bannerResult.status !== 'loaded') {
    return null;
  }

  if (bannerResult.source === 'android_native_sdk') {
    return <div className="h-14 sm:hidden" aria-hidden="true" />;
  }

  return (
    <div
      aria-label="Sponsored Banner Advertisement"
      className="max-w-6xl mx-auto px-3 sm:px-4 mb-3"
    >
      <div className="rounded-xl border theme-border theme-bg-card px-3 py-2 flex items-center justify-between gap-2 text-xs theme-shadow">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-1.5 py-0.5 rounded bg-amber-600 text-white text-[9px] font-bold uppercase shrink-0">
            Ad
          </span>
          <span className="font-semibold theme-text-main truncate">
            {bannerResult.headline || 'Sponsored Banner'}
          </span>
          {bannerResult.isTestAd && (
            <span className="text-[10px] font-mono text-sky-700 dark:text-sky-400 shrink-0">
              Test Ad
            </span>
          )}
        </div>
        <span className="text-[10px] font-mono theme-text-tertiary shrink-0">
          {bannerResult.adUnitId}
        </span>
      </div>
    </div>
  );
};
