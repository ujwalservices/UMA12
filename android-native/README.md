# Uma AI — Capacitor + Android Studio Full Device Control APK Kit

This folder contains the real native Kotlin files needed to turn **Uma** into a full-control Android APK that can:
- Float over **other Android apps** (`SYSTEM_ALERT_WINDOW` via `UmaOverlayService.kt`)
- Act as an Android **Live Home-Screen Wallpaper** (`WallpaperService` via `UmaWallpaperService.kt`)
- Place **direct calls**, send **WhatsApp intents**, **open installed apps**, and toggle the **flashlight** (`UmaDevicePlugin.kt`)

> **Important Security Note:** Never put `GEMINI_API_KEY` inside the Android APK. Host the Express backend (`/server.ts`) on Cloud Run / Railway / Render and configure `VITE_API_BASE_URL` or your deployed HTTPS origin before running `npm run build`.

## Step-by-Step Build Instructions

```bash
# 1. Install Capacitor packages locally (do NOT skip Android Studio SDK setup)
npm install @capacitor/core @capacitor/cli @capacitor/android

# 2. Build Uma web bundle (creates dist/)
npm run build

# 3. Create the Android Studio project
npx cap add android
npx cap sync android
```

## Copy Native Kotlin Files Into `android/`

1. Copy these three Kotlin files into `android/app/src/main/java/com/uma/assistant/`:
   - `UmaDevicePlugin.kt`
   - `UmaOverlayService.kt`
   - `UmaWallpaperService.kt`
2. Register `UmaDevicePlugin` inside `MainActivity.kt`:
   ```kotlin
   package com.uma.assistant

   import android.os.Bundle
   import com.getcapacitor.BridgeActivity

   class MainActivity : BridgeActivity() {
       override fun onCreate(savedInstanceState: Bundle?) {
           registerPlugin(UmaDevicePlugin::class.java)
           super.onCreate(savedInstanceState)
       }
   }
   ```
3. Merge the permissions and `<service>` declarations from `AndroidManifest.permissions.xml` into `android/app/src/main/AndroidManifest.xml`.
4. Add `res/xml/uma_wallpaper.xml` (snippet included in `AndroidManifest.permissions.xml`).
5. Run:
   ```bash
   npx cap sync android
   npx cap open android
   ```
6. In **Android Studio**: Wait for Gradle sync → **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
7. Install `app-debug.apk` on your Android phone and grant:
   - **Display over other apps** (for floating Uma over WhatsApp/YouTube/Home)
   - **Phone / Contacts / Microphone** (only for the voice commands you use)
   - Optional: Select **Uma Live Wallpaper** in your phone's Wallpaper picker.
