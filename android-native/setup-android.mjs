#!/usr/bin/env node
/**
 * Idempotent helper script that installs Uma's native Kotlin device-control
 * plugin, floating overlay service, live wallpaper service, XML resources,
 * AndroidManifest permissions/services, and Kotlin Gradle support into the
 * Capacitor-generated `android/` folder.
 *
 * Usage (after `npx cap add android`):
 *   node android-native/setup-android.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const ANDROID_DIR = path.join(ROOT, 'android');
const APP_DIR = path.join(ANDROID_DIR, 'app');
const MAIN_DIR = path.join(APP_DIR, 'src', 'main');
const PKG_REL = path.join('java', 'com', 'uma', 'assistant');
const PKG_DIR = path.join(MAIN_DIR, PKG_REL);
const RES_XML_DIR = path.join(MAIN_DIR, 'res', 'xml');
const MANIFEST_PATH = path.join(MAIN_DIR, 'AndroidManifest.xml');

const KOTLIN_FILES = [
  'UmaDevicePlugin.kt',
  'UmaOverlayService.kt',
  'UmaWallpaperService.kt',
];

const WALLPAPER_XML = `<?xml version="1.0" encoding="utf-8"?>
<wallpaper xmlns:android="http://schemas.android.com/apk/res/android"
    android:thumbnail="@mipmap/ic_launcher"
    android:description="@string/app_name" />
`;

const REQUIRED_PERMISSIONS = [
  'android.permission.INTERNET',
  'android.permission.RECORD_AUDIO',
  'android.permission.WAKE_LOCK',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.CALL_PHONE',
  'android.permission.READ_CONTACTS',
  'android.permission.CAMERA',
];

const REQUIRED_QUERY_PACKAGES = [
  'com.whatsapp',
  'com.whatsapp.w4b',
  'com.google.android.youtube',
  'com.instagram.android',
  'com.google.android.apps.maps',
  'com.google.android.gm',
  'com.spotify.music',
];

const OVERLAY_SERVICE_BLOCK = `        <service
            android:name="com.uma.assistant.UmaOverlayService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="specialUse">
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="Floating voice assistant avatar overlay" />
        </service>`;

const WALLPAPER_SERVICE_BLOCK = `        <service
            android:name="com.uma.assistant.UmaWallpaperService"
            android:label="Uma Live Wallpaper"
            android:exported="true"
            android:permission="android.permission.BIND_WALLPAPER">
            <intent-filter>
                <action android:name="android.service.wallpaper.WallpaperService" />
            </intent-filter>
            <meta-data
                android:name="android.service.wallpaper"
                android:resource="@xml/uma_wallpaper" />
        </service>`;

const KOTLIN_GRADLE_VERSION = '2.0.21';

function fail(message) {
  console.error(`\n[Uma Android Setup] Error: ${message}\n`);
  process.exit(1);
}

function log(message) {
  console.log(`[Uma Android Setup] ${message}`);
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyKotlinFiles() {
  ensureDir(PKG_DIR);
  for (const file of KOTLIN_FILES) {
    const src = path.join(__dirname, file);
    if (!fs.existsSync(src)) {
      fail(`Missing native source file: android-native/${file}`);
    }
    const dest = path.join(PKG_DIR, file);
    fs.copyFileSync(src, dest);
    log(`Copied ${file} -> android/app/src/main/${PKG_REL}/${file}`);
  }
}

function writeWallpaperXml() {
  ensureDir(RES_XML_DIR);
  const dest = path.join(RES_XML_DIR, 'uma_wallpaper.xml');
  if (!fs.existsSync(dest) || fs.readFileSync(dest, 'utf8') !== WALLPAPER_XML) {
    fs.writeFileSync(dest, WALLPAPER_XML, 'utf8');
    log('Wrote android/app/src/main/res/xml/uma_wallpaper.xml');
  } else {
    log('uma_wallpaper.xml already up to date.');
  }
}

function patchMainActivity() {
  const ktPath = path.join(PKG_DIR, 'MainActivity.kt');
  const javaPath = path.join(PKG_DIR, 'MainActivity.java');

  if (fs.existsSync(ktPath)) {
    let src = fs.readFileSync(ktPath, 'utf8');
    if (src.includes('registerPlugin(UmaDevicePlugin::class.java)')) {
      log('MainActivity.kt already registers UmaDevicePlugin.');
      return;
    }
    if (!src.includes('import android.os.Bundle')) {
      src = src.replace(
        /^(package\s+[^\r\n]+\r?\n)/,
        '$1\nimport android.os.Bundle\n'
      );
    }
    if (/override\s+fun\s+onCreate\s*\(/.test(src)) {
      src = src.replace(
        /(super\.onCreate\s*\([^)]*\))/,
        'registerPlugin(UmaDevicePlugin::class.java)\n        $1'
      );
    } else if (/class\s+MainActivity\s*:\s*BridgeActivity\(\)\s*\{/.test(src)) {
      src = src.replace(
        /class\s+MainActivity\s*:\s*BridgeActivity\(\)\s*\{/,
        `class MainActivity : BridgeActivity() {\n    override fun onCreate(savedInstanceState: Bundle?) {\n        registerPlugin(UmaDevicePlugin::class.java)\n        super.onCreate(savedInstanceState)\n    }`
      );
    } else if (/class\s+MainActivity\s*:\s*BridgeActivity\(\)/.test(src)) {
      src = src.replace(
        /class\s+MainActivity\s*:\s*BridgeActivity\(\)/,
        `class MainActivity : BridgeActivity() {\n    override fun onCreate(savedInstanceState: Bundle?) {\n        registerPlugin(UmaDevicePlugin::class.java)\n        super.onCreate(savedInstanceState)\n    }\n}`
      );
    } else {
      log('Warning: Could not auto-patch MainActivity.kt — please add registerPlugin(UmaDevicePlugin::class.java) before super.onCreate(savedInstanceState).');
      return;
    }
    fs.writeFileSync(ktPath, src, 'utf8');
    log('Patched MainActivity.kt to register UmaDevicePlugin.');
    return;
  }

  if (fs.existsSync(javaPath)) {
    let src = fs.readFileSync(javaPath, 'utf8');
    if (src.includes('registerPlugin(UmaDevicePlugin.class)')) {
      log('MainActivity.java already registers UmaDevicePlugin.');
      return;
    }
    if (!src.includes('import android.os.Bundle;')) {
      src = src.replace(
        /^(package\s+[^;]+;\r?\n)/,
        '$1\nimport android.os.Bundle;\n'
      );
    }
    if (/protected\s+void\s+onCreate\s*\(/.test(src)) {
      src = src.replace(
        /(super\.onCreate\s*\([^)]*\)\s*;)/,
        'registerPlugin(UmaDevicePlugin.class);\n        $1'
      );
    } else if (/public\s+class\s+MainActivity\s+extends\s+BridgeActivity\s*\{/.test(src)) {
      src = src.replace(
        /public\s+class\s+MainActivity\s+extends\s+BridgeActivity\s*\{/,
        `public class MainActivity extends BridgeActivity {\n    @Override\n    public void onCreate(Bundle savedInstanceState) {\n        registerPlugin(UmaDevicePlugin.class);\n        super.onCreate(savedInstanceState);\n    }`
      );
    } else {
      log('Warning: Could not auto-patch MainActivity.java — please add registerPlugin(UmaDevicePlugin.class); before super.onCreate(savedInstanceState);.');
      return;
    }
    fs.writeFileSync(javaPath, src, 'utf8');
    log('Patched MainActivity.java to register UmaDevicePlugin.');
    return;
  }

  log(`Warning: MainActivity not found in android/app/src/main/${PKG_REL}. Check appId in capacitor.config.json.`);
}

function patchAndroidManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    fail('Missing android/app/src/main/AndroidManifest.xml');
  }

  let xml = fs.readFileSync(MANIFEST_PATH, 'utf8');
  let changed = false;

  // 1. Insert missing <uses-permission> and <uses-feature> before <application
  const manifestAdditions = [];
  for (const perm of REQUIRED_PERMISSIONS) {
    if (!xml.includes(`android:name="${perm}"`)) {
      manifestAdditions.push(`    <uses-permission android:name="${perm}" />`);
    }
  }
  if (!xml.includes('android:name="android.hardware.camera.flash"')) {
    manifestAdditions.push(
      '    <uses-feature android:name="android.hardware.camera.flash" android:required="false" />'
    );
  }

  if (manifestAdditions.length > 0) {
    if (xml.includes('<application')) {
      xml = xml.replace(
        /([ \t]*<application)/,
        `${manifestAdditions.join('\n')}\n\n$1`
      );
    } else {
      xml = xml.replace(
        '</manifest>',
        `${manifestAdditions.join('\n')}\n</manifest>`
      );
    }
    changed = true;
    log(`Added ${manifestAdditions.length} permission/feature entries to AndroidManifest.xml.`);
  }

  // 2. Insert/merge Android 11+ <queries> packages
  const missingPackages = REQUIRED_QUERY_PACKAGES.filter(
    (pkg) => !xml.includes(`<package android:name="${pkg}"`)
  );
  if (missingPackages.length > 0) {
    const pkgLines = missingPackages
      .map((pkg) => `        <package android:name="${pkg}" />`)
      .join('\n');
    if (xml.includes('<queries>')) {
      xml = xml.replace('</queries>', `${pkgLines}\n    </queries>`);
    } else {
      const queriesBlock = `    <queries>\n${pkgLines}\n    </queries>`;
      xml = xml.replace(
        /([ \t]*<application)/,
        `${queriesBlock}\n\n$1`
      );
    }
    changed = true;
    log(`Added ${missingPackages.length} <queries> package entries to AndroidManifest.xml.`);
  }

  // 3. Insert missing <service> blocks inside <application>
  const serviceAdditions = [];
  if (!xml.includes('com.uma.assistant.UmaOverlayService')) {
    serviceAdditions.push(OVERLAY_SERVICE_BLOCK);
  }
  if (!xml.includes('com.uma.assistant.UmaWallpaperService')) {
    serviceAdditions.push(WALLPAPER_SERVICE_BLOCK);
  }
  if (serviceAdditions.length > 0) {
    xml = xml.replace(
      /([ \t]*<\/application>)/,
      `\n${serviceAdditions.join('\n\n')}\n$1`
    );
    changed = true;
    log(`Added ${serviceAdditions.length} native service entries to AndroidManifest.xml.`);
  }

  if (changed) {
    fs.writeFileSync(MANIFEST_PATH, xml, 'utf8');
  } else {
    log('AndroidManifest.xml already contains all Uma permissions, queries, and services.');
  }
}

function ensureKotlinGradleSupport() {
  const rootGradlePath = path.join(ANDROID_DIR, 'build.gradle');
  const appGradlePath = path.join(APP_DIR, 'build.gradle');

  if (!fs.existsSync(rootGradlePath) || !fs.existsSync(appGradlePath)) {
    log('Skipping Kotlin Gradle check (Groovy build.gradle files not found).');
    return;
  }

  // Root android/build.gradle
  let rootGradle = fs.readFileSync(rootGradlePath, 'utf8');
  if (
    !rootGradle.includes('kotlin-gradle-plugin') &&
    !rootGradle.includes('org.jetbrains.kotlin.android')
  ) {
    const depPattern = /(buildscript\s*\{[\s\S]*?dependencies\s*\{)/;
    if (depPattern.test(rootGradle)) {
      rootGradle = rootGradle.replace(
        depPattern,
        `$1\n        classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:${KOTLIN_GRADLE_VERSION}'`
      );
      fs.writeFileSync(rootGradlePath, rootGradle, 'utf8');
      log(`Added kotlin-gradle-plugin:${KOTLIN_GRADLE_VERSION} to android/build.gradle.`);
    } else {
      log('Note: Add org.jetbrains.kotlin.android plugin to android/build.gradle if Gradle asks for Kotlin.');
    }
  } else {
    log('android/build.gradle already has Kotlin plugin configured.');
  }

  // App android/app/build.gradle
  let appGradle = fs.readFileSync(appGradlePath, 'utf8');
  let appChanged = false;
  if (
    !appGradle.includes('kotlin-android') &&
    !appGradle.includes('org.jetbrains.kotlin.android')
  ) {
    if (appGradle.includes("apply plugin: 'com.android.application'")) {
      appGradle = appGradle.replace(
        "apply plugin: 'com.android.application'",
        "apply plugin: 'com.android.application'\napply plugin: 'kotlin-android'"
      );
      appChanged = true;
    } else if (/plugins\s*\{/.test(appGradle)) {
      appGradle = appGradle.replace(
        /(plugins\s*\{)/,
        `$1\n    id 'org.jetbrains.kotlin.android'`
      );
      appChanged = true;
    }
  }

  if (appChanged) {
    if (!appGradle.includes('kotlinOptions')) {
      const capGradlePath = path.join(APP_DIR, 'capacitor.build.gradle');
      const capGradle = fs.existsSync(capGradlePath)
        ? fs.readFileSync(capGradlePath, 'utf8')
        : '';
      const combined = `${appGradle}\n${capGradle}`;
      const jvmTarget =
        combined.includes('VERSION_17') && !combined.includes('VERSION_21')
          ? '17'
          : '21';
      appGradle = appGradle.replace(
        /(android\s*\{)/,
        `$1\n    kotlinOptions {\n        jvmTarget = '${jvmTarget}'\n    }`
      );
      log(`Enabled Kotlin Android plugin (jvmTarget ${jvmTarget}) in android/app/build.gradle.`);
    } else {
      log('Enabled Kotlin Android plugin in android/app/build.gradle.');
    }
    fs.writeFileSync(appGradlePath, appGradle, 'utf8');
  } else {
    log('android/app/build.gradle already has Kotlin configured.');
  }
}

function main() {
  if (!fs.existsSync(ANDROID_DIR)) {
    fail(
      'The `android/` folder does not exist yet.\n' +
        'Run these commands first:\n' +
        '  npm install @capacitor/core @capacitor/cli @capacitor/android\n' +
        '  npm run build\n' +
        '  npx cap add android\n' +
        '  node android-native/setup-android.mjs\n' +
        'Or simply run: npm run android:init'
    );
  }

  copyKotlinFiles();
  writeWallpaperXml();
  patchMainActivity();
  patchAndroidManifest();
  ensureKotlinGradleSupport();

  console.log('\n[Uma Android Setup] Done! Next steps:');
  console.log('  1. npx cap sync android');
  console.log('  2. npx cap open android');
  console.log('  3. In Android Studio: Build -> Build Bundle(s) / APK(s) -> Build APK(s)\n');
}

main();
