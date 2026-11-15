import React, { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { User, ViewMode } from '../types';
import {
  AdConsentChoice,
  canShowAdsOnView,
  canUserSeeAds,
  getStoredAdConsent,
  requestAdConsentInfo,
  setStoredAdConsent,
} from '../services/admobService';

interface AdConsentNoticeProps {
  user: User;
  currentView: ViewMode;
  hasEditingProperty?: boolean;
  adsEnabled?: boolean;
}

/**
 * Lightweight UMP / Privacy Consent Notice for Free-Tier Users.
 * - Never blocks core app functionality.
 * - Never shown on Login, Registration, Add Property, or Edit Property screens.
 * - Persists user choice ('personalized' vs 'non_personalized') for AdMob requests.
 */
export const AdConsentNotice: React.FC<AdConsentNoticeProps> = ({
  user,
  currentView,
  hasEditingProperty = false,
  adsEnabled = true,
}) => {
  const [consent, setConsent] = useState<AdConsentChoice>(() => getStoredAdConsent());
  const [dismissed, setDismissed] = useState(false);

  const eligible =
    canUserSeeAds(user, adsEnabled) &&
    canShowAdsOnView(currentView, hasEditingProperty) &&
    (currentView === 'dashboard' || currentView === 'my_properties' || currentView === 'search');

  useEffect(() => {
    if (!eligible || consent !== 'unset') return;
    requestAdConsentInfo().then((status) => {
      if (status !== 'unset') {
        setConsent(status);
      }
    });
  }, [eligible, consent]);

  if (!eligible || consent !== 'unset' || dismissed) {
    return null;
  }

  const handleChoose = (choice: 'personalized' | 'non_personalized') => {
    setStoredAdConsent(choice);
    setConsent(choice);
  };

  return (
    <div
      role="region"
      aria-label="Ad Privacy Choice"
      className="max-w-6xl mx-auto px-3 sm:px-4 pt-3"
    >
      <div className="rounded-2xl theme-bg-card border theme-border p-3.5 theme-shadow flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold theme-text-main">
              Ad Privacy & Consent Preferences
            </div>
            <p className="text-[11px] theme-text-secondary leading-relaxed mt-0.5">
              CM INVENTORY WALLET Free Tier shows labeled Google AdMob partner ads without accessing your private property records. Choose how ads are served (changeable anytime in Settings).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => handleChoose('non_personalized')}
            className="px-3 py-1.5 rounded-xl theme-bg-subtle border theme-border text-[11px] font-semibold theme-text-main hover:border-sky-500 transition"
          >
            Non-Personalized Ads
          </button>
          <button
            type="button"
            onClick={() => handleChoose('personalized')}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold transition shadow-xs"
          >
            Accept & Continue
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="p-1.5 rounded-lg theme-text-tertiary hover:theme-text-main"
            title="Dismiss for now (defaults to non-personalized ads)"
            aria-label="Dismiss privacy notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
