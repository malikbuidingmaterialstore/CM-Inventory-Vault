# CM INVENTORY WALLET — Final Native Android & Remote AdMob Release Guide

## One-Time Android Build Settings vs. Remotely Manageable Settings

| Setting | Where Configured | Changeable Without Rebuilding App? |
| --- | --- | --- |
| **AdMob App ID (`~`)** | Embedded in `AndroidManifest.xml` via `res/values/admob.xml` (`com.google.android.gms.ads.APPLICATION_ID`) | **NO** — Google's native SDK requires this inside the compiled APK/AAB manifest. Configure once before the final Play Store build. |
| **Native Ad Unit ID (`/`)** | Owner Dashboard -> **Advertisement Manager** | **YES** — Saved in server DB (`PUT /api/owner/admob/config`) and synced dynamically to all Android clients. |
| **Banner Ad Unit ID (`/`)** | Owner Dashboard -> **Advertisement Manager** | **YES** — Supplied dynamically over the air. |
| **Production Ads Master Switch (ON/OFF)** | Owner Dashboard -> **Advertisement Manager** | **YES** — One-click live activation/deactivation across all devices. |
| **Banner Ads Switch (ON/OFF)** | Owner Dashboard -> **Advertisement Manager** | **YES** — Disabled by default; toggle live anytime. |
| **Native Ad Frequency (e.g. `3`)** | Owner Dashboard -> **Advertisement Manager** | **YES** — Dynamically updates property card spacing (`3`, `6`, `9`...) across all devices. |

---

## Step 1: One-Time Android Studio / Capacitor Setup (Local Machine)

The Google Mobile Ads Android SDK cannot run inside a browser TWA (`PWABuilder`) or inside this Linux cloud container without an Android SDK toolchain. On your local machine (Node 20+ & Android Studio installed):

```bash
# 1. Install Capacitor Core, CLI, and Android platform
npm install @capacitor/core @capacitor/android
npm install -D @capacitor/cli

# 2. Set your web URL/build env cleanly (.env from .env.example)
# For your final Play Store release build:
# VITE_ADMOB_TEST_MODE="false"
# VITE_ADMOB_APP_ID="ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY"

# 3. Build web bundle and add Android project
npm run build
npx cap add android
```

---

## Step 2: Copy Required Native Android Files

Copy each template from `android-native-admob/` into your generated `android/` folder:

1. **Dependencies (`android/app/build.gradle`)**:
   Add the lines from `android-native-admob/app_build_gradle_additions.txt` inside `dependencies { ... }`:
   - `com.google.android.gms:play-services-ads:23.6.0`
   - `com.google.android.ump:user-messaging-platform:3.1.0`

2. **Manifest Permissions & App ID (`android/app/src/main/AndroidManifest.xml`)**:
   Merge `android-native-admob/AndroidManifest_additions.xml`:
   - `<uses-permission android:name="android.permission.INTERNET" />`
   - `<uses-permission android:name="com.google.android.gms.permission.AD_ID" />`
   - `<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="@string/admob_app_id" />`

3. **Real AdMob App ID (`android/app/src/main/res/values/admob.xml`)**:
   Copy `android-native-admob/res_values_admob.xml` to `android/app/src/main/res/values/admob.xml` and set your **real AdMob App ID** in `admob_app_id` (replace `REPLACE_WITH_YOUR_ADMOB_APP_ID`).
   > Native and Banner Ad Unit IDs do **not** need to be hardcoded here—once published, enter and change them anytime inside your **Owner Dashboard -> Advertisement Manager**!

4. **Capacitor Native Plugin (`android/app/src/main/java/com/cminventorywallet/app/`)**:
   - Copy `android-native-admob/CMInventoryAdMobPlugin.kt`
   - Copy `android-native-admob/MainActivity.kt`

5. **Sync & Open Android Studio**:
   ```bash
   npm run build
   npx cap sync android
   npx cap open android
   ```

---

## Step 3: Build Signed Release `.aab` & Publish

1. Verify test ads first on a physical Android device with `VITE_ADMOB_TEST_MODE="true"` and official Google test IDs.
2. For production release, set `VITE_ADMOB_TEST_MODE="false"`, run `npm run build && npx cap sync android`.
3. In Android Studio: **Build -> Generate Signed Bundle / APK -> Android App Bundle**.
4. Sign with your **existing Google Play Console upload keystore** and increment `versionCode` & `versionName` in `android/app/build.gradle`.
5. Upload the `.aab` to Google Play Console, update **App content -> Advertising ID** to **Yes**, update **Data Safety** (Advertising ID), and publish `app-ads.txt` on your website root.
6. After release, log in as **Owner** -> open **Ads & Paid Membership -> Advertisement Manager**, enter your real **Native Ad Unit ID** (and optional **Banner Ad Unit ID**), set your **Frequency**, and click **Turn Production Ads ON**!
