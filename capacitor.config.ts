/**
 * Capacitor configuration for compiling Uma AI into a native Android APK
 * with full device control (floating overlay over other apps, live wallpaper,
 * direct calls, WhatsApp intents, flashlight, and app launching).
 *
 * Run locally with Android Studio installed:
 *   npm install @capacitor/core @capacitor/cli @capacitor/android
 *   npm run build
 *   npx cap add android
 *   npx cap sync android
 *   npx cap open android
 */
const config = {
  appId: 'com.uma.assistant',
  appName: 'Uma AI',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
    // Point the APK to your deployed HTTPS Uma backend so GEMINI_API_KEY stays server-side.
    // Uncomment and replace if loading live UI remotely instead of bundled dist/:
    // url: 'https://ais-pre-wfnmiygujiqryo7han5fb7-400948527075.asia-southeast1.run.app',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#0f0c18',
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
