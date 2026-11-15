import { AdMobRemoteConfig } from '../types';

/**
 * Google AdMob Configuration for CM INVENTORY WALLET
 *
 * ONE-TIME BUILD SETTING:
 * - `appId` (AdMob App ID) MUST be embedded in AndroidManifest.xml / res/values/admob.xml
 *   during the Android build and is displayed read-only after build.
 *
 * REMOTELY CONTROLLED SETTINGS (Owner Dashboard -> Advertisement Manager):
 * - production_ads_enabled (Master Switch, OFF by default)
 * - native_ad_unit_id
 * - banner_ad_unit_id
 * - banner_ads_enabled (OFF by default)
 * - native_ad_frequency (Default: 3)
 */

export const ADMOB_PLACEHOLDERS = {
  APP_ID: 'REPLACE_WITH_YOUR_ADMOB_APP_ID',
  NATIVE_AD_UNIT_ID: 'REPLACE_WITH_YOUR_ADMOB_NATIVE_AD_UNIT_ID',
  BANNER_AD_UNIT_ID: 'REPLACE_WITH_YOUR_ADMOB_BANNER_AD_UNIT_ID',
} as const;

/**
 * Official Google Mobile Ads Android Test Ad Unit IDs (Development / Testing ONLY)
 * Source: https://developers.google.com/admob/android/test-ads
 */
export const GOOGLE_TEST_AD_UNITS = {
  APP_ID: 'ca-app-pub-3940256099942544~3347511713',
  NATIVE_AD_UNIT_ID: 'ca-app-pub-3940256099942544/2247696110',
  BANNER_AD_UNIT_ID: 'ca-app-pub-3940256099942544/6300978111',
} as const;

export const NATIVE_AD_INTERVAL = 3;
export const ADMOB_APP_ID_REGEX = /^ca-app-pub-\d{16}~\d{10}$/;
export const ADMOB_UNIT_ID_REGEX = /^ca-app-pub-\d{16}\/\d{10}$/;
export const GOOGLE_TEST_PUB_PREFIX = 'ca-app-pub-3940256099942544';

export const DEFAULT_REMOTE_ADMOB_CONFIG: AdMobRemoteConfig = {
  production_ads_enabled: false,
  native_ad_unit_id: '',
  banner_ad_unit_id: '',
  banner_ads_enabled: false,
  native_ad_frequency: NATIVE_AD_INTERVAL,
  embedded_app_id: ADMOB_PLACEHOLDERS.APP_ID,
  native_sdk_verified: false,
  native_sdk_version: '',
  consent_sdk_verified: false,
};

export interface AdMobConfig {
  appId: string;
  nativeAdUnitId: string;
  bannerAdUnitId: string;
  productionAdsEnabled: boolean;
  bannerEnabled: boolean;
  isTestMode: boolean;
  nativeInterval: number;
  effectiveAppId: string | null;
  effectiveNativeAdUnitId: string | null;
  effectiveBannerAdUnitId: string | null;
  hasRealAppId: boolean;
  hasRealNativeAdUnit: boolean;
  hasRealBannerAdUnit: boolean;
}

export function isPlaceholderAdMobId(value?: string | null): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return (
    trimmed.startsWith('REPLACE_WITH_YOUR_') ||
    trimmed === 'YOUR_ADMOB_APP_ID' ||
    trimmed === 'YOUR_ADMOB_NATIVE_AD_UNIT_ID' ||
    trimmed === 'YOUR_ADMOB_BANNER_AD_UNIT_ID'
  );
}

export function isOfficialGoogleTestId(value?: string | null): boolean {
  if (!value) return false;
  return value.trim().startsWith(GOOGLE_TEST_PUB_PREFIX);
}

export function isValidProductionAdUnitId(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return ADMOB_UNIT_ID_REGEX.test(trimmed) && !isOfficialGoogleTestId(trimmed);
}

export function isValidProductionAppId(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return ADMOB_APP_ID_REGEX.test(trimmed) && !isOfficialGoogleTestId(trimmed);
}

export function sanitizeNativeFrequency(value?: number | null): number {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 25) {
    return NATIVE_AD_INTERVAL;
  }
  return num;
}

function readEnv(key: string): string | undefined {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    if (metaEnv && typeof metaEnv[key] === 'string') {
      return metaEnv[key];
    }
  } catch {
    // Fallback for Node/tsx unit test execution outside Vite
  }
  if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string') {
    return process.env[key];
  }
  return undefined;
}

function isDevRuntime(): boolean {
  try {
    const metaEnv = (import.meta as unknown as { env?: { DEV?: boolean } }).env;
    if (metaEnv && typeof metaEnv.DEV === 'boolean') {
      return metaEnv.DEV;
    }
  } catch {
    // ignore
  }
  return typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production';
}

export function getAdMobConfig(
  overrides?: Partial<Record<string, string>>,
  remoteConfig?: AdMobRemoteConfig | null,
  remoteFailed: boolean = false
): AdMobConfig {
  const rawAppId =
    remoteConfig?.embedded_app_id && !isPlaceholderAdMobId(remoteConfig.embedded_app_id)
      ? remoteConfig.embedded_app_id
      : overrides?.VITE_ADMOB_APP_ID ?? readEnv('VITE_ADMOB_APP_ID') ?? ADMOB_PLACEHOLDERS.APP_ID;

  const rawNativeUnit =
    remoteConfig?.native_ad_unit_id ||
    overrides?.VITE_ADMOB_NATIVE_AD_UNIT_ID ||
    readEnv('VITE_ADMOB_NATIVE_AD_UNIT_ID') ||
    ADMOB_PLACEHOLDERS.NATIVE_AD_UNIT_ID;

  const rawBannerUnit =
    remoteConfig?.banner_ad_unit_id ||
    overrides?.VITE_ADMOB_BANNER_AD_UNIT_ID ||
    readEnv('VITE_ADMOB_BANNER_AD_UNIT_ID') ||
    ADMOB_PLACEHOLDERS.BANNER_AD_UNIT_ID;

  const rawTestMode = overrides?.VITE_ADMOB_TEST_MODE ?? readEnv('VITE_ADMOB_TEST_MODE');
  const isTestMode =
    rawTestMode !== undefined
      ? rawTestMode.toLowerCase().trim() === 'true'
      : isDevRuntime();

  const rawEnvBannerEnabled =
    overrides?.VITE_ADMOB_BANNER_ENABLED ?? readEnv('VITE_ADMOB_BANNER_ENABLED');

  // If remote configuration failed to load cleanly, force production ads & banner OFF safely.
  const productionAdsEnabled = remoteFailed
    ? false
    : Boolean(remoteConfig?.production_ads_enabled);

  const bannerEnabled = remoteFailed
    ? false
    : remoteConfig !== undefined && remoteConfig !== null
    ? Boolean(remoteConfig.banner_ads_enabled)
    : rawEnvBannerEnabled !== undefined
    ? rawEnvBannerEnabled.toLowerCase().trim() === 'true'
    : false;

  const nativeInterval = sanitizeNativeFrequency(remoteConfig?.native_ad_frequency);

  const hasRealAppId = isValidProductionAppId(rawAppId);
  const hasRealNativeAdUnit = isValidProductionAdUnitId(rawNativeUnit);
  const hasRealBannerAdUnit = isValidProductionAdUnitId(rawBannerUnit);

  const effectiveAppId = isTestMode
    ? GOOGLE_TEST_AD_UNITS.APP_ID
    : hasRealAppId
    ? rawAppId.trim()
    : null;

  // Production Native Ads ONLY resolve when remote Master Switch is ON and real Unit ID is valid.
  // Dev Test Ads ONLY resolve when explicitly in Test Mode and remote config did not fail.
  const effectiveNativeAdUnitId = remoteFailed
    ? null
    : isTestMode
    ? GOOGLE_TEST_AD_UNITS.NATIVE_AD_UNIT_ID
    : productionAdsEnabled && hasRealNativeAdUnit
    ? rawNativeUnit.trim()
    : null;

  const effectiveBannerAdUnitId = remoteFailed || !bannerEnabled
    ? null
    : isTestMode
    ? GOOGLE_TEST_AD_UNITS.BANNER_AD_UNIT_ID
    : productionAdsEnabled && hasRealBannerAdUnit
    ? rawBannerUnit.trim()
    : null;

  return {
    appId: rawAppId.trim(),
    nativeAdUnitId: rawNativeUnit.trim(),
    bannerAdUnitId: rawBannerUnit.trim(),
    productionAdsEnabled,
    bannerEnabled,
    isTestMode,
    nativeInterval,
    effectiveAppId,
    effectiveNativeAdUnitId,
    effectiveBannerAdUnitId,
    hasRealAppId,
    hasRealNativeAdUnit,
    hasRealBannerAdUnit,
  };
}
