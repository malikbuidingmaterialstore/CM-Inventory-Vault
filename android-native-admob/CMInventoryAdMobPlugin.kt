package com.cminventorywallet.app

import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.widget.FrameLayout
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.ads.mediation.admob.AdMobAdapter
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdLoader
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.nativead.NativeAd
import com.google.android.gms.ads.nativead.NativeAdOptions
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import java.util.concurrent.ConcurrentHashMap

@CapacitorPlugin(name = "CMInventoryAdMob")
class CMInventoryAdMobPlugin : Plugin() {

    private var initialized = false
    private val loadedNativeAds = ConcurrentHashMap<String, NativeAd>()
    private var bannerView: AdView? = null

    /**
     * Reports live native SDK availability, MobileAds SDK version, UMP consent readiness,
     * and the compiled AndroidManifest.xml AdMob App ID back to React & the remote backend.
     */
    @PluginMethod
    fun getSdkStatus(call: PluginCall) {
        val manifestAppId = readManifestAdMobAppId()
        val consentInfo = UserMessagingPlatform.getConsentInformation(context)
        val isPlaceholder = manifestAppId.isBlank() ||
            manifestAppId.startsWith("REPLACE_WITH_YOUR_") ||
            manifestAppId.startsWith("ca-app-pub-3940256099942544")

        val consentStatus = when (consentInfo.consentStatus) {
            ConsentInformation.ConsentStatus.OBTAINED -> "personalized"
            ConsentInformation.ConsentStatus.NOT_REQUIRED -> "non_personalized"
            else -> "unset"
        }

        val ret = JSObject()
            .put("sdkAvailable", true)
            .put("sdkVersion", MobileAds.getVersion().toString())
            .put("embeddedAppId", manifestAppId)
            .put("isPlaceholderAppId", isPlaceholder)
            .put("canRequestAds", consentInfo.canRequestAds())
            .put("consentStatus", consentStatus)

        call.resolve(ret)
    }

    @PluginMethod
    fun initialize(call: PluginCall) {
        val manifestAppId = readManifestAdMobAppId()
        if (manifestAppId.isBlank() || manifestAppId.startsWith("REPLACE_WITH_YOUR_")) {
            call.reject("AndroidManifest AdMob APPLICATION_ID placeholder detected. Rebuild with real App ID in res/values/admob.xml.")
            return
        }

        if (initialized) {
            call.resolve(JSObject().put("initialized", true))
            return
        }

        activity.runOnUiThread {
            MobileAds.initialize(context) {
                initialized = true
                call.resolve(JSObject().put("initialized", true))
            }
        }
    }

    @PluginMethod
    fun requestConsentInfo(call: PluginCall) {
        val params = ConsentRequestParameters.Builder().build()
        val consentInfo = UserMessagingPlatform.getConsentInformation(context)

        activity.runOnUiThread {
            consentInfo.requestConsentInfoUpdate(
                activity,
                params,
                {
                    UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity) { _ ->
                        val status = if (consentInfo.consentStatus == ConsentInformation.ConsentStatus.OBTAINED) {
                            "personalized"
                        } else {
                            "non_personalized"
                        }
                        val ret = JSObject()
                            .put("status", status)
                            .put("canRequestAds", consentInfo.canRequestAds())
                        call.resolve(ret)
                    }
                },
                { _ ->
                    val ret = JSObject()
                        .put("status", "non_personalized")
                        .put("canRequestAds", consentInfo.canRequestAds())
                    call.resolve(ret)
                }
            )
        }
    }

    /**
     * Dynamically accepts adUnitId supplied from the Remote Advertisement Manager backend.
     */
    @PluginMethod
    fun loadNativeAd(call: PluginCall) {
        val adUnitId = call.getString("adUnitId")
        val slotIndex = call.getInt("slotIndex", 0) ?: 0
        val nonPersonalizedOnly = call.getBoolean("nonPersonalizedOnly", true) ?: true

        if (adUnitId.isNullOrBlank() || adUnitId.startsWith("REPLACE_WITH_YOUR_")) {
            call.reject("Native Ad Unit ID not configured in remote dashboard")
            return
        }

        val consentInfo = UserMessagingPlatform.getConsentInformation(context)
        if (!consentInfo.canRequestAds() && consentInfo.consentStatus == ConsentInformation.ConsentStatus.REQUIRED) {
            call.reject("UMP user consent required before requesting production ads")
            return
        }

        activity.runOnUiThread {
            val clickId = "native_slot_${slotIndex}_${System.currentTimeMillis()}"
            val adLoader = AdLoader.Builder(context, adUnitId)
                .forNativeAd { nativeAd ->
                    loadedNativeAds[clickId]?.destroy()
                    loadedNativeAds[clickId] = nativeAd

                    val payload = JSObject()
                        .put("headline", nativeAd.headline ?: "Sponsored Partner")
                        .put("body", nativeAd.body ?: "")
                        .put("advertiser", nativeAd.advertiser ?: "Sponsored")
                        .put("callToAction", nativeAd.callToAction ?: "Learn More")
                        .put("nativeClickId", clickId)
                        .put("isTestAd", adUnitId.contains("3940256099942544"))

                    call.resolve(payload)
                }
                .withAdListener(object : AdListener() {
                    override fun onAdFailedToLoad(adError: LoadAdError) {
                        call.reject("AdMob Native load failed: ${adError.message}")
                    }
                })
                .withNativeAdOptions(
                    NativeAdOptions.Builder()
                        .setAdChoicesPlacement(NativeAdOptions.ADCHOICES_TOP_RIGHT)
                        .build()
                )
                .build()

            adLoader.loadAd(buildAdRequest(nonPersonalizedOnly))
        }
    }

    @PluginMethod
    fun recordNativeAdClick(call: PluginCall) {
        val clickId = call.getString("nativeClickId")
        val nativeAd = if (clickId != null) loadedNativeAds[clickId] else null
        activity.runOnUiThread {
            nativeAd?.performClick(Bundle())
            call.resolve()
        }
    }

    /**
     * Dynamically accepts Banner adUnitId supplied from the Remote Advertisement Manager backend.
     */
    @PluginMethod
    fun showBanner(call: PluginCall) {
        val adUnitId = call.getString("adUnitId")
        val nonPersonalizedOnly = call.getBoolean("nonPersonalizedOnly", true) ?: true

        if (adUnitId.isNullOrBlank() || adUnitId.startsWith("REPLACE_WITH_YOUR_")) {
            call.reject("Banner Ad Unit ID not configured")
            return
        }

        val consentInfo = UserMessagingPlatform.getConsentInformation(context)
        if (!consentInfo.canRequestAds() && consentInfo.consentStatus == ConsentInformation.ConsentStatus.REQUIRED) {
            call.reject("UMP user consent required before requesting banner ads")
            return
        }

        activity.runOnUiThread {
            removeBannerInternal()

            val adView = AdView(context).apply {
                setAdSize(AdSize.BANNER)
                setAdUnitId(adUnitId)
            }
            bannerView = adView

            val root = activity.findViewById<ViewGroup>(android.R.id.content)
            val density = context.resources.displayMetrics.density
            val bottomMarginPx = (68 * density).toInt()
            val params = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
                bottomMargin = bottomMarginPx
            }

            adView.adListener = object : AdListener() {
                override fun onAdLoaded() {
                    call.resolve(JSObject().put("shown", true))
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    removeBannerInternal()
                    call.reject("Banner failed: ${error.message}")
                }
            }

            root.addView(adView, params)
            adView.loadAd(buildAdRequest(nonPersonalizedOnly))
        }
    }

    @PluginMethod
    fun hideBanner(call: PluginCall) {
        activity.runOnUiThread {
            removeBannerInternal()
            call.resolve()
        }
    }

    override fun handleOnDestroy() {
        loadedNativeAds.values.forEach { it.destroy() }
        loadedNativeAds.clear()
        removeBannerInternal()
        super.handleOnDestroy()
    }

    private fun readManifestAdMobAppId(): String {
        return try {
            val appInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.packageManager.getApplicationInfo(
                    context.packageName,
                    PackageManager.ApplicationInfoFlags.of(PackageManager.GET_META_DATA.toLong())
                )
            } else {
                @Suppress("DEPRECATION")
                context.packageManager.getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
            }
            appInfo.metaData?.getString("com.google.android.gms.ads.APPLICATION_ID") ?: ""
        } catch (_: Exception) {
            ""
        }
    }

    private fun removeBannerInternal() {
        bannerView?.let { view ->
            (view.parent as? ViewGroup)?.removeView(view)
            view.destroy()
        }
        bannerView = null
    }

    private fun buildAdRequest(nonPersonalizedOnly: Boolean): AdRequest {
        val builder = AdRequest.Builder()
        if (nonPersonalizedOnly) {
            val extras = Bundle().apply {
                putString("npa", "1")
            }
            builder.addNetworkExtrasBundle(AdMobAdapter::class.java, extras)
        }
        return builder.build()
    }
}
