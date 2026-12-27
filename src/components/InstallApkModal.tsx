import React, { useState } from 'react';
import { Check, Copy, Download, Smartphone, X } from 'lucide-react';
import { BUBBLEWRAP_COMMANDS, CAPACITOR_COMMANDS } from '../data/knowledge';
import umaPluginKt from '../../android-native/UmaDevicePlugin.kt?raw';
import umaOverlayKt from '../../android-native/UmaOverlayService.kt?raw';
import umaWallpaperKt from '../../android-native/UmaWallpaperService.kt?raw';
import umaManifestXml from '../../android-native/AndroidManifest.permissions.xml?raw';
import capacitorConfigJson from '../../capacitor.config.json?raw';

interface InstallApkModalProps {
  open: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstallPWA: () => Promise<boolean>;
}

type NativeKitTab = 'commands' | 'config' | 'plugin' | 'overlay' | 'wallpaper' | 'manifest';

const NATIVE_KIT_TABS: Array<{ id: NativeKitTab; label: string; filename: string; content: string }> = [
  { id: 'commands', label: 'Setup', filename: 'setup-capacitor.sh', content: CAPACITOR_COMMANDS },
  { id: 'config', label: 'Config', filename: 'capacitor.config.json', content: capacitorConfigJson },
  { id: 'plugin', label: 'Plugin.kt', filename: 'UmaDevicePlugin.kt', content: umaPluginKt },
  { id: 'overlay', label: 'Overlay.kt', filename: 'UmaOverlayService.kt', content: umaOverlayKt },
  { id: 'wallpaper', label: 'Wallpaper.kt', filename: 'UmaWallpaperService.kt', content: umaWallpaperKt },
  { id: 'manifest', label: 'Manifest', filename: 'AndroidManifest.permissions.xml', content: umaManifestXml },
];

export const InstallApkModal: React.FC<InstallApkModalProps> = ({
  open,
  onClose,
  isInstallable,
  isInstalled,
  isIOS,
  onInstallPWA,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [installNote, setInstallNote] = useState<string>('');
  const [kitTab, setKitTab] = useState<NativeKitTab>('commands');

  if (!open) return null;

  const activeKit = NATIVE_KIT_TABS.find((t) => t.id === kitTab) || NATIVE_KIT_TABS[0];

  const copySnippet = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const downloadFile = (filename: string, content: string) => {
    try {
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // Download unavailable
    }
  };

  const handleInstall = async () => {
    const ok = await onInstallPWA();
    setInstallNote(ok ? 'Uma installed on your device home screen.' : 'Install prompt dismissed.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-apk-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl uma-glass-strong p-6 text-slate-100">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="install-apk-title" className="text-xl font-semibold text-white font-display">
              Install Uma on Android &amp; APK Guide
            </h2>
            <p className="mt-1 text-sm text-purple-100/75">
              Web runtime direct binary <span className="font-mono text-white">.apk</span> compile nahi kar sakta, par neeche Option 03 ka real <strong>Capacitor + Kotlin Starter Kit</strong> ready hai — files copy/download karke Android Studio me seedha APK build kar sakte ho.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install guide"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Option 1: Direct PWA Install */}
        <div className="mt-5 pb-5 border-b border-white/8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white font-display">
                01. Install Directly as Android App (PWA)
              </h3>
              <p className="mt-0.5 text-sm text-slate-400">
                Home screen icon, standalone full-screen mode, aur offline caching turant milta hai.
              </p>
            </div>
            {isInstalled ? (
              <span className="text-sm text-emerald-400 font-medium whitespace-nowrap">
                Already Installed
              </span>
            ) : isInstallable ? (
              <button
                type="button"
                onClick={handleInstall}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl uma-accent-btn text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Install App Now
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 text-xs text-slate-300 whitespace-nowrap">
                <Smartphone className="w-4 h-4 text-blue-400" />
                {isIOS ? 'Safari: Share → Add to Home Screen' : 'Chrome: Menu (⋮) → Install app'}
              </div>
            )}
          </div>
          {installNote && <p className="mt-2 text-xs text-emerald-400">{installNote}</p>}
        </div>

        {/* Option 2: Bubblewrap Signed APK */}
        <div className="mt-5 pb-5 border-b border-white/8">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white font-display">
                02. Build Direct Android APK (Bubblewrap TWA)
              </h3>
              <p className="mt-0.5 text-sm text-slate-400">
                Google ke official CLI se is hosted PWA URL ko seedha <span className="font-mono text-slate-300">app-release-signed.apk</span> me pack karein.
              </p>
            </div>
            <button
              type="button"
              onClick={() => copySnippet('bubblewrap', BUBBLEWRAP_COMMANDS)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 text-xs text-slate-200 hover:bg-white/5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedId === 'bubblewrap' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedId === 'bubblewrap' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="mt-3 p-3 rounded-lg bg-[#090D14] border border-white/8 overflow-x-auto text-xs font-mono text-slate-300 leading-relaxed">
            <code>{BUBBLEWRAP_COMMANDS}</code>
          </pre>
        </div>

        {/* Option 3: Capacitor Native APK + Real Kotlin Starter Kit */}
        <div className="mt-5 space-y-3">
          <div>
            <h3 className="text-base font-semibold text-white font-display">
              03. Full Device Control APK (Capacitor + Android Studio)
            </h3>
            <p className="mt-0.5 text-sm text-slate-400">
              Floating overlay over other apps (<span className="font-mono text-slate-200">SYSTEM_ALERT_WINDOW</span>), OS live wallpaper (<span className="font-mono text-slate-200">WallpaperService</span>), direct calls, WhatsApp intents, app launching, aur flashlight ke liye real Kotlin starter files ready hain (<span className="font-mono text-slate-300">/android-native/</span>).
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Native Android kit files">
            {NATIVE_KIT_TABS.map((tab) => {
              const active = tab.id === kitTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setKitTab(tab.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white/15 border-white/35 text-white'
                      : 'bg-black/25 border-white/10 text-purple-100/70 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="rounded-xl bg-[#090D14] border border-white/10 overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/8 bg-white/[0.03]">
              <span className="text-xs font-mono text-purple-100/80 truncate">
                {activeKit.filename}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadFile(activeKit.filename, activeKit.content)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/12 text-xs text-slate-200 hover:bg-white/8 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => copySnippet(`kit_${activeKit.id}`, activeKit.content)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/12 text-xs text-slate-200 hover:bg-white/8 cursor-pointer"
                >
                  {copiedId === `kit_${activeKit.id}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedId === `kit_${activeKit.id}` ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
            <pre className="p-3.5 max-h-64 overflow-auto text-[11px] font-mono text-slate-300 leading-relaxed">
              <code>{activeKit.content}</code>
            </pre>
          </div>
          <p className="text-[11px] text-purple-100/60">
            Register <span className="font-mono text-purple-100/85">UmaDevicePlugin::class.java</span> inside <span className="font-mono text-purple-100/85">MainActivity.kt</span> — poori guide <span className="font-mono text-purple-100/85">/android-native/README.md</span> me saved hai. Web app me <span className="font-mono text-purple-100/85">nativeBridge.ts</span> already connected hai.
          </p>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium text-white cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
