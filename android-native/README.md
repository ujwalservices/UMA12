# Uma AI — Zero-Terminal APK & Android Studio Guide

This folder contains the native Kotlin device-control kit that turns **Uma** into a full-control Android APK with:
- **Floating overlay over other apps** (`UmaOverlayService.kt`, Android 14+ `specialUse` foreground service)
- **Live Home-Screen Wallpaper** (`UmaWallpaperService.kt`)
- **Direct calls, WhatsApp intents, app launching, and flashlight** (`UmaDevicePlugin.kt`)
- **Automated setup script** (`setup-android.mjs`) that copies Kotlin files, creates `res/xml/uma_wallpaper.xml`, registers `UmaDevicePlugin` in `MainActivity`, merges permissions/queries/services into `AndroidManifest.xml`, and matches Kotlin `jvmTarget` (`21` or `17`) to your Capacitor Gradle config.

> **Security Note:** Never put secret API keys (`GEMINI_API_KEY`, `ANTHROPIC_API_KEYS`, `MICROSOFT_CLIENT_SECRET`, etc.) inside the Android APK. Host your backend (`/server.ts`) on Cloud Run / Railway / Render, then add `"url"` inside `"server"` in `capacitor.config.json` so the APK talks securely to your live HTTPS server.

---

## Option 1: 100% Zero-Terminal Cloud APK (GitHub Actions)
No terminal, no Node.js, and no Android Studio required!

1. Push this repo to GitHub using the **GitHub** button in chat.
2. Open your repo on GitHub → click the **Actions** tab.
3. Click **Build Uma Android APK** (it runs automatically on push, or click **Run workflow**).
4. Once green (~3–4 minutes), scroll to **Artifacts** and download:
   - **`uma-debug-apk`** → ready-to-install **`app-debug.apk`**!
   - **`uma-android-studio-project`** → ready-made **`android/`** folder to open directly in Android Studio (`File → Open → android`).

---

## Option 2: Windows Double-Click (`BUILD-APK.bat`)
No typing required on your PC!

1. Make sure **Node.js LTS** and **Android Studio** are installed.
2. Download/clone the repo to your Windows PC.
3. Double-click **`BUILD-APK.bat`** in the project root folder.
   - It automatically installs dependencies, generates/syncs `android/`, installs the Kotlin device-control kit, and opens **Android Studio**.
4. In **Android Studio**, wait for **Gradle Sync** → click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
5. Output file: `android/app/build/outputs/apk/debug/app-debug.apk`.

---

## Option 3: Manual Terminal Steps (macOS / Linux / Advanced)

```bash
git clone <your-github-repo-url>
cd <your-repo-folder>
npm install
npm install @capacitor/core@7 @capacitor/cli@7 @capacitor/android@7
npm run android:init
npm run android:open
```

## Optional: Connecting the APK to Your Live AI Backend
Open `capacitor.config.json` and add `"url"` inside `"server"` pointing to your deployed HTTPS backend URL:

```json
"server": {
  "androidScheme": "https",
  "url": "https://your-deployed-uma-backend.run.app"
}
```

Then push to GitHub (Option 1) or double-click `BUILD-APK.bat` (Option 2) again to rebuild.

## Optional: Google Workspace OAuth on Clone
If you use the Google Workspace Hub locally, copy `.env.example` to `.env` and fill in the optional `VITE_FIREBASE_*` values for your own Firebase web app. Without them, the rest of Uma (chat, voice, multi-provider AI, web explorer, and native Android controls) still builds and runs cleanly.
