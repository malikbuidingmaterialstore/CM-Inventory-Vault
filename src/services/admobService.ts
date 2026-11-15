import { useEffect, useState } from 'react';
import {
  DEFAULT_REMOTE_ADMOB_CONFIG,
  getAdMobConfig,
  GOOGLE_TEST_AD_UNITS,
  isValidProductionAppId,
  NATIVE_AD_INTERVAL,
  sanitizeNativeFrequency,
} from '../config/admob';
import { AdMobRemoteConfig, User, ViewMode } from '../types';

export type AdConsentChoice = 'unset' | 'personalized' | 'non_personalized';
export type RemoteConfigStatus = 'idle' | 'loading' | 'ready' | 'failed';

export interface RemoteAdMobState {
  config: AdMobRemoteConfig;
  adsEnabled: boolean;
  status: RemoteConfigStatus;
  lastFetchedAt: number | null;
  error: string | null;
}

export interface NativeSdkStatus {
  sdkAvailable: boolean;
  sdkVersion: string;
  embeddedAppId: string;
  isPlaceholderAppId: boolean;
  canRequestAds: boolean;
  consentStatus: AdConsentChoice;
}

export interface NativeAdPayload {
  slotIndex: number;
  adUnitId: string;
  headline: string;
  body: string;
  advertiser: string;
  callToAction: string;
  badgeLabel: 'Ad' | 'Sponsored';
  isTestAd: boolean;
  source: 'android_native_sdk' | 'google_test_preview';
  nativeClickId?: string;
}

export interface NativeAdLoadResult {
  status: 'loaded' | 'failed' | 'unavailable';
  ad?: NativeAdPayload;
  reason?: string;
}

export interface BannerAdLoadResult {
  status: 'loaded' | 'disabled' | 'failed' | 'unavailable';
  adUnitId?: string;
  isTestAd?: boolean;
  headline?: string;
  advertiser?: string;
  callToAction?: string;
  source?: 'android_native_sdk' | 'google_test_preview';
  reason?: string;
}

interface CapacitorAdMobPlugin {
  initialize(options: { appId: string; isTestMode: boolean; nonPersonalizedOnly: boolean }): Promise<{ initialized: boolean }>;
  getSdkStatus?(): Promise<{
    sdkAvailable: boolean;
    sdkVersion?: string;
    embeddedAppId?: string;
    isPlaceholderAppId?: boolean;
    canRequestAds?: boolean;
    consentStatus?: AdConsentChoice;
  }>;
  requestConsentInfo(): Promise<{ status: AdConsentChoice; canRequestAds: boolean }>;
  loadNativeAd(options: {
    adUnitId: string;
    slotIndex: number;
    nonPersonalizedOnly: boolean;
  }): Promise<{
    headline: string;
    body: string;
    advertiser?: string;
    callToAction?: string;
    nativeClickId?: string;
    isTestAd?: boolean;
  }>;
  recordNativeAdClick?(options: { nativeClickId?: string; slotIndex: number }): Promise<void>;
  showBanner(options: {
    adUnitId: string;
    position: 'bottom_above_nav' | 'top';
    nonPersonalizedOnly: boolean;
  }): Promise<{ shown: boolean }>;
  hideBanner(): Promise<void>;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      CMInventoryAdMob?: CapacitorAdMobPlugin;
    };
  };
}

const CONSENT_STORAGE_KEY = 'cm_wallet_ad_consent';
const REMOTE_CONFIG_STORAGE_KEY = 'cm_wallet_admob_remote_config';
const SLOT_CACHE_TTL_MS = 120_000;
const REMOTE_CONFIG_TTL_MS = 60_000;

const nativeAdCache = new Map<string, { timestamp: number; result: NativeAdLoadResult }>();
const inflightRequests = new Map<string, Promise<NativeAdLoadResult>>();
let sdkInitialized = false;

let remoteState: RemoteAdMobState = {
  config: { ...DEFAULT_REMOTE_ADMOB_CONFIG },
  adsEnabled: false,
  status: 'idle',
  lastFetchedAt: null,
  error: null,
};

const remoteListeners = new Set<(state: RemoteAdMobState) => void>();

function notifyRemoteListeners() {
  remoteListeners.forEach((cb) => {
    try {
      cb(remoteState);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function subscribeRemoteAdMobConfig(cb: (state: RemoteAdMobState) => void): () => void {
  remoteListeners.add(cb);
  cb(remoteState);
  return () => {
    remoteListeners.delete(cb);
  };
}

export function getRemoteAdMobState(): RemoteAdMobState {
  return remoteState;
}

function isValidRemoteConfigPayload(payload: unknown): payload is { ads_enabled?: boolean; admob_config: AdMobRemoteConfig } {
  if (!payload || typeof payload !== 'object') return false;
  const cfg = (payload as { admob_config?: unknown }).admob_config;
  if (!cfg || typeof cfg !== 'object') return false;
  const rec = cfg as Record<string, unknown>;
  if (typeof rec.production_ads_enabled !== 'boolean') return false;
  if (typeof rec.banner_ads_enabled !== 'boolean') return false;
  if (typeof rec.native_ad_frequency !== 'number' || !Number.isFinite(rec.native_ad_frequency)) return false;
  return true;
}

export function applyRemoteAdMobConfig(
  admobConfig: AdMobRemoteConfig,
  adsEnabled: boolean = true
): RemoteAdMobState {
  const prev = remoteState;
  const sanitized: AdMobRemoteConfig = {
    ...DEFAULT_REMOTE_ADMOB_CONFIG,
    ...admobConfig,
    native_ad_frequency: sanitizeNativeFrequency(admobConfig.native_ad_frequency),
  };

  remoteState = {
    config: sanitized,
    adsEnabled: Boolean(adsEnabled),
    status: 'ready',
    lastFetchedAt: Date.now(),
    error: null,
  };

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(REMOTE_CONFIG_STORAGE_KEY, JSON.stringify({
        ads_enabled: remoteState.adsEnabled,
        admob_config: sanitized,
        cached_at: remoteState.lastFetchedAt,
      }));
    }
  } catch {
    // ignore storage quota errors
  }

  // Clear ad cache if Master Switch, unit IDs, banner toggle, or frequency changed
  if (
    prev.config.production_ads_enabled !== sanitized.production_ads_enabled ||
    prev.config.native_ad_unit_id !== sanitized.native_ad_unit_id ||
    prev.config.banner_ad_unit_id !== sanitized.banner_ad_unit_id ||
    prev.config.banner_ads_enabled !== sanitized.banner_ads_enabled ||
    prev.config.native_ad_frequency !== sanitized.native_ad_frequency ||
    prev.adsEnabled !== remoteState.adsEnabled
  ) {
    nativeAdCache.clear();
  }

  // Immediately tear down active native banner if turned OFF remotely
  if (!sanitized.production_ads_enabled || !sanitized.banner_ads_enabled || !remoteState.adsEnabled) {
    hideOptionalBannerAd();
  }

  notifyRemoteListeners();
  return remoteState;
}

export function markRemoteAdMobConfigFailed(reason: string): RemoteAdMobState {
  // Rule 6 & Test 11: Failed remote configuration keeps production ads strictly DISABLED safely.
  remoteState = {
    config: {
      ...remoteState.config,
      production_ads_enabled: false,
      banner_ads_enabled: false,
    },
    adsEnabled: false,
    status: 'failed',
    lastFetchedAt: remoteState.lastFetchedAt,
    error: reason,
  };
  nativeAdCache.clear();
  hideOptionalBannerAd();
  notifyRemoteListeners();
  return remoteState;
}

export async function refreshRemoteAdMobConfig(options?: {
  force?: boolean;
  fetcher?: () => Promise<{ ads_enabled: boolean; admob_config: AdMobRemoteConfig }>;
}): Promise<RemoteAdMobState> {
  if (
    !options?.force &&
    remoteState.status === 'ready' &&
    remoteState.lastFetchedAt &&
    Date.now() - remoteState.lastFetchedAt < REMOTE_CONFIG_TTL_MS
  ) {
    return remoteState;
  }

  try {
    let data: unknown;
    if (options?.fetcher) {
      data = await options.fetcher();
    } else {
      const response = await fetch('/api/admob/config', {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!response.ok) {
        return markRemoteAdMobConfigFailed(`Remote config HTTP ${response.status}`);
      }
      data = await response.json();
    }

    if (!isValidRemoteConfigPayload(data)) {
      return markRemoteAdMobConfigFailed('Invalid remote AdMob configuration payload');
    }

    return applyRemoteAdMobConfig(data.admob_config, Boolean(data.ads_enabled));
  } catch (err) {
    return markRemoteAdMobConfigFailed(
      err instanceof Error ? err.message : 'Unable to reach remote AdMob config server'
    );
  }
}

export function useRemoteAdMobConfig(): RemoteAdMobState {
  const [state, setState] = useState<RemoteAdMobState>(() => getRemoteAdMobState());

  useEffect(() => {
    return subscribeRemoteAdMobConfig(setState);
  }, []);

  return state;
}

/**
 * Pure helper: Returns true after every `interval` property cards (default from remote config: 3 -> #3, #6, #9...).
 */
export function shouldShowNativeAdAfterIndex(
  index: number,
  interval: number = remoteState.config.native_ad_frequency || NATIVE_AD_INTERVAL
): boolean {
  const safeInterval = sanitizeNativeFrequency(interval);
  if (index < 0) return false;
  return (index + 1) % safeInterval === 0;
}

/**
 * Pure helper: Deterministic ad slot index (0, 1, 2...).
 */
export function getNativeAdSlotIndex(
  index: number,
  interval: number = remoteState.config.native_ad_frequency || NATIVE_AD_INTERVAL
): number {
  const safeInterval = sanitizeNativeFrequency(interval);
  return Math.floor(index / safeInterval);
}

/**
 * Screens where advertisements are strictly prohibited.
 */
export const AD_BLOCKED_VIEWS: ReadonlySet<ViewMode> = new Set<ViewMode>([
  'add_property',
  'edit_property',
  'owner_control',
]);

export function canUserSeeAds(user?: User | null, adsEnabled: boolean = true): boolean {
  if (!user) return false;
  if (adsEnabled === false) return false;
  if (user.role === 'owner') return false;
  if (user.is_ad_free || user.subscription_tier === 'pro') return false;
  return true;
}

export function canShowAdsOnView(view: ViewMode, hasEditingProperty: boolean = false): boolean {
  if (hasEditingProperty) return false;
  return !AD_BLOCKED_VIEWS.has(view);
}

export function getStoredAdConsent(): AdConsentChoice {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'unset';
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (raw === 'personalized' || raw === 'non_personalized' || raw === 'unset') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'unset';
}

export function setStoredAdConsent(choice: AdConsentChoice): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, choice);
      window.dispatchEvent(new CustomEvent('cm-ad-consent-changed', { detail: choice }));
    }
  } catch {
    // ignore
  }
  nativeAdCache.clear();
}

export function getCapacitorAdMobPlugin(): CapacitorAdMobPlugin | null {
  if (typeof window === 'undefined') return null;
  const win = window as CapacitorWindow;
  const plugin = win.Capacitor?.Plugins?.CMInventoryAdMob;
  if (!plugin) return null;
  const isNative = typeof win.Capacitor?.isNativePlatform === 'function' ? win.Capacitor.isNativePlatform() : true;
  return isNative ? plugin : null;
}

export function isNativeAndroidAdMobAvailable(): boolean {
  return getCapacitorAdMobPlugin() !== null;
}

export async function inspectNativeSdkStatus(): Promise<NativeSdkStatus> {
  const plugin = getCapacitorAdMobPlugin();
  if (!plugin) {
    return {
      sdkAvailable: false,
      sdkVersion: '',
      embeddedAppId: 'REPLACE_WITH_YOUR_ADMOB_APP_ID',
      isPlaceholderAppId: true,
      canRequestAds: false,
      consentStatus: getStoredAdConsent(),
    };
  }

  if (typeof plugin.getSdkStatus === 'function') {
    try {
      const res = await plugin.getSdkStatus();
      const appId = (res?.embeddedAppId || '').trim();
      return {
        sdkAvailable: Boolean(res?.sdkAvailable),
        sdkVersion: res?.sdkVersion || '',
        embeddedAppId: appId || 'REPLACE_WITH_YOUR_ADMOB_APP_ID',
        isPlaceholderAppId: Boolean(res?.isPlaceholderAppId ?? !isValidProductionAppId(appId)),
        canRequestAds: Boolean(res?.canRequestAds),
        consentStatus: res?.consentStatus || getStoredAdConsent(),
      };
    } catch {
      // fall through
    }
  }

  return {
    sdkAvailable: true,
    sdkVersion: 'unknown',
    embeddedAppId: remoteState.config.embedded_app_id || 'REPLACE_WITH_YOUR_ADMOB_APP_ID',
    isPlaceholderAppId: !isValidProductionAppId(remoteState.config.embedded_app_id),
    canRequestAds: getStoredAdConsent() !== 'unset',
    consentStatus: getStoredAdConsent(),
  };
}

/**
 * Official Google Test Native Ad sample payloads for dev/testing ONLY.
 */
const GOOGLE_TEST_NATIVE_SAMPLES: ReadonlyArray<{
  headline: string;
  body: string;
  advertiser: string;
  callToAction: string;
}> = [
  {
    headline: 'Test Ad: Google AdMob Native Unit',
    body: 'Official Google Mobile Ads Native test creative. Production inventory loads from your Remote Ad Unit ID on Capacitor Android.',
    advertiser: 'Google AdMob Test',
    callToAction: 'Learn More',
  },
  {
    headline: 'Test Ad: Real Estate Partner Inventory',
    body: 'Sample native placement verified with Google test unit ca-app-pub-3940256099942544/2247696110.',
    advertiser: 'AdMob Test Network',
    callToAction: 'Visit Site',
  },
  {
    headline: 'Test Ad: Native Listing Placement',
    body: 'Non-intrusive native card placed dynamically according to Owner Advertisement Manager frequency.',
    advertiser: 'Google Test Network',
    callToAction: 'Open Details',
  },
];

export async function initializeAdMobOnce(): Promise<boolean> {
  if (sdkInitialized) return true;
  const config = getAdMobConfig(undefined, remoteState.config, remoteState.status === 'failed');
  const plugin = getCapacitorAdMobPlugin();
  if (!plugin || !config.effectiveAppId) {
    return false;
  }

  try {
    const consent = getStoredAdConsent();
    const res = await plugin.initialize({
      appId: config.effectiveAppId,
      isTestMode: config.isTestMode,
      nonPersonalizedOnly: consent !== 'personalized',
    });
    sdkInitialized = Boolean(res?.initialized);
    return sdkInitialized;
  } catch {
    return false;
  }
}

export async function requestAdConsentInfo(): Promise<AdConsentChoice> {
  const plugin = getCapacitorAdMobPlugin();
  if (plugin && typeof plugin.requestConsentInfo === 'function') {
    try {
      const result = await plugin.requestConsentInfo();
      if (result?.status) {
        setStoredAdConsent(result.status);
        return result.status;
      }
    } catch {
      // fall through
    }
  }
  return getStoredAdConsent();
}

export async function loadNativeAd(
  slotIndex: number,
  options?: {
    isOnline?: boolean;
    simulateFailure?: boolean;
    envOverrides?: Partial<Record<string, string>>;
    remoteConfigOverride?: AdMobRemoteConfig | null;
    remoteFailedOverride?: boolean;
  }
): Promise<NativeAdLoadResult> {
  if (options?.simulateFailure) {
    return { status: 'failed', reason: 'Simulated ad load failure' };
  }

  const online =
    options?.isOnline !== undefined
      ? options.isOnline
      : typeof navigator !== 'undefined'
      ? navigator.onLine
      : true;

  if (!online) {
    return { status: 'unavailable', reason: 'Device is offline' };
  }

  const isFailed = options?.remoteFailedOverride ?? (remoteState.status === 'failed');
  if (isFailed) {
    return { status: 'unavailable', reason: 'Remote AdMob config failed; ads disabled safely' };
  }

  const effectiveRemote = options?.remoteConfigOverride !== undefined ? options.remoteConfigOverride : remoteState.config;
  const config = getAdMobConfig(options?.envOverrides, effectiveRemote, isFailed);
  const unitId = config.effectiveNativeAdUnitId;

  if (!unitId) {
    return {
      status: 'unavailable',
      reason: config.productionAdsEnabled
        ? 'Valid Native Ad Unit ID not yet configured'
        : 'Production Ads Master Switch is OFF',
    };
  }

  const consent = getStoredAdConsent();
  const nonPersonalizedOnly = consent !== 'personalized';
  const plugin = getCapacitorAdMobPlugin();

  // Rule 3: Native production ads load ONLY when production ads are enabled AND consent is satisfied.
  if (!config.isTestMode && !config.productionAdsEnabled) {
    return {
      status: 'unavailable',
      reason: 'Production Ads Master Switch is OFF',
    };
  }

  if (plugin && !config.isTestMode && consent === 'unset') {
    const resolvedConsent = await requestAdConsentInfo();
    if (resolvedConsent === 'unset') {
      return {
        status: 'unavailable',
        reason: 'Waiting for user consent verification (UMP)',
      };
    }
  }

  const cacheKey = `${unitId}::slot=${slotIndex}::npa=${nonPersonalizedOnly ? '1' : '0'}`;
  const cached = nativeAdCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < SLOT_CACHE_TTL_MS) {
    return cached.result;
  }

  const existingInflight = inflightRequests.get(cacheKey);
  if (existingInflight) {
    return existingInflight;
  }

  const requestPromise = (async (): Promise<NativeAdLoadResult> => {
    if (plugin) {
      try {
        await initializeAdMobOnce();
        const nativeRes = await plugin.loadNativeAd({
          adUnitId: unitId,
          slotIndex,
          nonPersonalizedOnly,
        });

        if (!nativeRes || !nativeRes.headline) {
          return { status: 'failed', reason: 'Native SDK returned empty ad payload' };
        }

        const loaded: NativeAdLoadResult = {
          status: 'loaded',
          ad: {
            slotIndex,
            adUnitId: unitId,
            headline: nativeRes.headline,
            body: nativeRes.body || '',
            advertiser: nativeRes.advertiser || 'Sponsored Partner',
            callToAction: nativeRes.callToAction || 'Learn More',
            badgeLabel: 'Ad',
            isTestAd: Boolean(
              nativeRes.isTestAd || config.isTestMode || unitId === GOOGLE_TEST_AD_UNITS.NATIVE_AD_UNIT_ID
            ),
            source: 'android_native_sdk',
            nativeClickId: nativeRes.nativeClickId,
          },
        };
        nativeAdCache.set(cacheKey, { timestamp: Date.now(), result: loaded });
        return loaded;
      } catch (err) {
        return {
          status: 'failed',
          reason: err instanceof Error ? err.message : 'Native AdMob load error',
        };
      }
    }

    // Without Capacitor native Android SDK, NEVER render real production AdMob ads.
    // Only Google Test Ad preview renders when explicit dev/test mode is ON.
    if (!config.isTestMode) {
      return {
        status: 'unavailable',
        reason: 'Native Google AdMob SDK available on Capacitor Android release build',
      };
    }

    const sample = GOOGLE_TEST_NATIVE_SAMPLES[slotIndex % GOOGLE_TEST_NATIVE_SAMPLES.length];
    const testResult: NativeAdLoadResult = {
      status: 'loaded',
      ad: {
        slotIndex,
        adUnitId: GOOGLE_TEST_AD_UNITS.NATIVE_AD_UNIT_ID,
        headline: sample.headline,
        body: sample.body,
        advertiser: sample.advertiser,
        callToAction: sample.callToAction,
        badgeLabel: 'Ad',
        isTestAd: true,
        source: 'google_test_preview',
      },
    };
    nativeAdCache.set(cacheKey, { timestamp: Date.now(), result: testResult });
    return testResult;
  })();

  inflightRequests.set(cacheKey, requestPromise);
  try {
    return await requestPromise;
  } finally {
    inflightRequests.delete(cacheKey);
  }
}

export async function recordNativeAdInteraction(ad: NativeAdPayload): Promise<void> {
  const plugin = getCapacitorAdMobPlugin();
  if (plugin && typeof plugin.recordNativeAdClick === 'function' && ad.nativeClickId) {
    try {
      await plugin.recordNativeAdClick({
        nativeClickId: ad.nativeClickId,
        slotIndex: ad.slotIndex,
      });
    } catch {
      // fail silently without blocking user
    }
  }
}

export async function loadOptionalBannerAd(options?: {
  isOnline?: boolean;
  envOverrides?: Partial<Record<string, string>>;
  remoteConfigOverride?: AdMobRemoteConfig | null;
  remoteFailedOverride?: boolean;
}): Promise<BannerAdLoadResult> {
  const isFailed = options?.remoteFailedOverride ?? (remoteState.status === 'failed');
  if (isFailed) {
    return { status: 'disabled', reason: 'Remote config failed; banner ads disabled safely' };
  }

  const effectiveRemote = options?.remoteConfigOverride !== undefined ? options.remoteConfigOverride : remoteState.config;
  const config = getAdMobConfig(options?.envOverrides, effectiveRemote, isFailed);

  if (!config.bannerEnabled) {
    return { status: 'disabled', reason: 'Banner Ads disabled in Advertisement Manager' };
  }

  if (!config.isTestMode && !config.productionAdsEnabled) {
    return { status: 'disabled', reason: 'Production Ads Master Switch is OFF' };
  }

  const online =
    options?.isOnline !== undefined
      ? options.isOnline
      : typeof navigator !== 'undefined'
      ? navigator.onLine
      : true;

  if (!online) {
    return { status: 'unavailable', reason: 'Device is offline' };
  }

  if (!config.effectiveBannerAdUnitId) {
    return { status: 'unavailable', reason: 'Banner Ad Unit ID not configured' };
  }

  const consent = getStoredAdConsent();
  const nonPersonalizedOnly = consent !== 'personalized';
  const plugin = getCapacitorAdMobPlugin();

  if (plugin) {
    try {
      await initializeAdMobOnce();
      const res = await plugin.showBanner({
        adUnitId: config.effectiveBannerAdUnitId,
        position: 'bottom_above_nav',
        nonPersonalizedOnly,
      });
      if (!res?.shown) {
        return { status: 'failed', reason: 'Native banner failed to display' };
      }
      return {
        status: 'loaded',
        adUnitId: config.effectiveBannerAdUnitId,
        isTestAd:
          config.isTestMode || config.effectiveBannerAdUnitId === GOOGLE_TEST_AD_UNITS.BANNER_AD_UNIT_ID,
        source: 'android_native_sdk',
      };
    } catch (err) {
      return {
        status: 'failed',
        reason: err instanceof Error ? err.message : 'Native banner error',
      };
    }
  }

  if (!config.isTestMode) {
    return {
      status: 'unavailable',
      reason: 'Google AdMob Banner SDK requires Capacitor Android build',
    };
  }

  return {
    status: 'loaded',
    adUnitId: GOOGLE_TEST_AD_UNITS.BANNER_AD_UNIT_ID,
    isTestAd: true,
    headline: 'Test Banner Ad (320x50)',
    advertiser: 'Google AdMob Test',
    callToAction: 'Test Unit',
    source: 'google_test_preview',
  };
}

export async function hideOptionalBannerAd(): Promise<void> {
  const plugin = getCapacitorAdMobPlugin();
  if (plugin && typeof plugin.hideBanner === 'function') {
    try {
      await plugin.hideBanner();
    } catch {
      // ignore
    }
  }
}

export function clearAdMobCacheForTesting(): void {
  nativeAdCache.clear();
  inflightRequests.clear();
  sdkInitialized = false;
  remoteState = {
    config: { ...DEFAULT_REMOTE_ADMOB_CONFIG },
    adsEnabled: false,
    status: 'idle',
    lastFetchedAt: null,
    error: null,
  };
}
