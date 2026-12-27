# Uma AI — Git Clone to Android Studio APK Guide

This folder contains the native Kotlin device-control kit that turns **Uma** into a full-control Android APK with:
- **Floating overlay over other apps** (`UmaOverlayService.kt` with Android 14+ `specialUse` foreground service support)
- **Live Home-Screen Wallpaper** (`UmaWallpaperService.kt`)
- **Direct calls, WhatsApp intents, app launching, and flashlight** (`UmaDevicePlugin.kt`)
- **One-command automated setup script** (`setup-android.mjs`) that copies Kotlin files, creates `res/xml/uma_wallpaper.xml`, registers `UmaDevicePlugin` in `MainActivity`, merges permissions/queries/services into `AndroidManifest.xml`, and enables Kotlin in Gradle.

> **Security Note:** Never put secret API keys (`GEMINI_API_KEY`, `ANTHROPIC_API_KEYS`, `MICROSOFT_CLIENT_SECRET`, etc.) inside the Android APK. Host your backend (`/server.ts`) on Cloud Run / Railway / Render, then uncomment `server.url` in `capacitor.config.ts` so the APK talks securely to your live HTTPS server.

## Prerequisites
- **Node.js 20+**
- **Android Studio** (with Android SDK + JDK 17/21 installed)

## 4-Command `git clone` → Working APK

```bash
# 1. Clone your pushed GitHub repo & enter folder
git clone <your-github-repo-url>
cd <your-repo-folder>

# 2. Install web + Capacitor Android packages
npm install
npm install @capacitor/core @capacitor/cli @capacitor/android

# 3. Build web app, create android/, install Kotlin plugin + manifest + Gradle config, and sync
npm run android:init

# 4. Open project directly in Android Studio
npm run android:open
```

## Build the APK in Android Studio
1. Wait for **Gradle Sync** to finish in Android Studio.
2. Click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
3. Once complete, click **locate** (output file: `android/app/build/outputs/apk/debug/app-debug.apk`).
4. Install `app-debug.apk` on your Android phone and grant only the permissions you use:
   - **Display over other apps** (floating Uma avatar)
   - **Microphone / Phone / Contacts** (voice, calls, WhatsApp)
   - Optional: Choose **Uma Live Wallpaper** from your phone's Wallpaper picker.

## Updating After Code Changes
After editing React/TypeScript or Kotlin files:

```bash
npm run android:sync
npm run android:open
```

## Optional: Connecting the APK to Your Live AI Backend
Open `capacitor.config.ts` and uncomment `server.url` pointing to your deployed HTTPS backend URL:

```ts
server: {
  androidScheme: 'https',
  url: 'https://your-deployed-uma-backend.run.app',
},
```

Then run `npm run android:sync` before rebuilding the APK.

## Optional: Google Workspace OAuth on Clone
If you use the Google Workspace Hub locally, copy `.env.example` to `.env` and fill in the optional `VITE_FIREBASE_*` values for your own Firebase web app. Without them, the rest of Uma (chat, voice, multi-provider AI, web explorer, and native Android controls) still builds and runs cleanly.
