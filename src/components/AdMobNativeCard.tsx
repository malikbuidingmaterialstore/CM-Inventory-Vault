import React, { useEffect, useState } from 'react';
import { Crown, ExternalLink, Info, ShieldCheck } from 'lucide-react';
import { User } from '../types';
import {
  canUserSeeAds,
  loadNativeAd,
  NativeAdLoadResult,
  recordNativeAdInteraction,
  useRemoteAdMobConfig,
} from '../services/admobService';

interface AdMobNativeCardProps {
  user: User;
  slotIndex: number;
  adsEnabled?: boolean;
  isOnline?: boolean;
  onOpenUpgradeModal?: () => void;
  className?: string;
}

/**
 * Renders one Google AdMob Native Ad cleanly between property cards.
 * - Subscribes live to Remote AdMob Config from the Owner Advertisement Manager.
 * - Immediately collapses (returns null with zero empty space) when Master Switch is OFF,
 *   remote config fails, ad fails/unavailable, offline, PRO/Owner, or global adsEnabled=false.
 */
export const AdMobNativeCard: React.FC<AdMobNativeCardProps> = ({
  user,
  slotIndex,
  adsEnabled = true,
  isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true,
  onOpenUpgradeModal,
  className = 'col-span-full',
}) => {
  const remoteState = useRemoteAdMobConfig();
  const effectiveAdsEnabled = adsEnabled && (remoteState.status === 'ready' ? remoteState.adsEnabled : adsEnabled);
  const eligible = canUserSeeAds(user, effectiveAdsEnabled) && remoteState.status !== 'failed';

  const [result, setResult] = useState<NativeAdLoadResult | null>(null);
  const [showAdChoicesInfo, setShowAdChoicesInfo] = useState(false);

  useEffect(() => {
    let active = true;

    if (!eligible || !isOnline) {
      setResult(null);
      return;
    }

    const triggerLoad = () => {
      loadNativeAd(slotIndex, {
        isOnline,
        remoteConfigOverride: remoteState.config,
        remoteFailedOverride: remoteState.status === 'failed',
      })
        .then((res) => {
          if (active) setResult(res);
        })
        .catch(() => {
          if (active) setResult({ status: 'failed' });
        });
    };

    triggerLoad();

    window.addEventListener('cm-ad-consent-changed', triggerLoad);
    return () => {
      active = false;
      window.removeEventListener('cm-ad-consent-changed', triggerLoad);
    };
  }, [
    eligible,
    isOnline,
    slotIndex,
    remoteState.status,
    remoteState.config.production_ads_enabled,
    remoteState.config.native_ad_unit_id,
    remoteState.config.native_ad_frequency,
  ]);

  if (!eligible || !isOnline || !result || result.status !== 'loaded' || !result.ad) {
    return null;
  }

  const ad = result.ad;

  const handleCtaClick = async () => {
    await recordNativeAdInteraction(ad);
  };

  return (
    <aside
      aria-label="Sponsored Advertisement"
      data-testid={`admob-native-slot-${slotIndex}`}
      className={`theme-bg-card border border-amber-400/40 dark:border-amber-600/40 rounded-2xl p-4 theme-shadow transition-colors ${className}`}
    >
      {/* Top Policy Disclosure Header: Always visible "Ad" + "Sponsored" badge */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b theme-border">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-600 text-white text-[10px] font-bold tracking-wider uppercase">
            Ad
          </span>
          <span className="text-[11px] font-semibold theme-text-secondary">
            Sponsored · {ad.advertiser}
          </span>
          {ad.isTestAd && (
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-800">
              Test Ad
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowAdChoicesInfo((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[10px] theme-text-tertiary hover:theme-text-main transition"
            title="AdChoices & Google AdMob Info"
          >
            <Info className="w-3 h-3" />
            <span>AdChoices</span>
          </button>

          {onOpenUpgradeModal && (
            <button
              type="button"
              onClick={onOpenUpgradeModal}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline"
            >
              <Crown className="w-3 h-3 text-amber-600" />
              <span>Remove Ads</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Native Ad Content */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          <h3 className="text-sm font-bold theme-text-main font-brand leading-snug">
            {ad.headline}
          </h3>
          <p className="text-xs theme-text-secondary leading-relaxed line-clamp-2">
            {ad.body}
          </p>
          {ad.isTestAd && (
            <p className="text-[10px] font-mono theme-text-tertiary pt-0.5">
              Unit: {ad.adUnitId}
            </p>
          )}
        </div>

        {/* Neutral Advertiser Action Button */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={handleCtaClick}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl theme-bg-subtle hover:bg-amber-600 hover:text-white border theme-border text-xs font-bold theme-text-main transition active:scale-95 min-h-[38px]"
          >
            <span>{ad.callToAction}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {showAdChoicesInfo && (
        <div className="mt-3 pt-2.5 border-t theme-border flex items-start gap-2 text-[11px] theme-text-secondary">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
          <span>
            Served via Google Mobile Ads (AdMob). Advertisements are separated from your property listings and never counted in your inventory. Manage ad personalization in Settings.
          </span>
        </div>
      )}
    </aside>
  );
};
