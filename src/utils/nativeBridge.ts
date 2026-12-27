/**
 * Zero-dependency runtime bridge to the optional native Kotlin Capacitor plugin
 * (`android-native/UmaDevicePlugin.kt`). Safely no-ops when running in a web/PWA browser.
 */

export interface NativeUmaDevicePlugin {
  startFloatingOverlay: () => Promise<{ started?: boolean; needsPermission?: boolean; message?: string }>;
  stopFloatingOverlay: () => Promise<{ stopped?: boolean }>;
  openWallpaperPicker: () => Promise<{ opened?: boolean }>;
  placeCall: (opts: { phone: string }) => Promise<{ placed?: boolean; dialerOpened?: boolean }>;
  sendWhatsApp: (opts: { phone?: string; message?: string }) => Promise<{ opened?: boolean; fallback?: boolean }>;
  openApp: (opts: { app: string }) => Promise<{ opened?: boolean; package?: string }>;
  toggleFlashlight: (opts: { enabled: boolean }) => Promise<{ enabled?: boolean }>;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      UmaDevice?: NativeUmaDevicePlugin;
    };
  };
}

export function getNativeUmaPlugin(): NativeUmaDevicePlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as CapacitorWindow).Capacitor;
  if (!cap?.Plugins?.UmaDevice) return null;
  if (typeof cap.isNativePlatform === 'function' && !cap.isNativePlatform()) {
    return null;
  }
  return cap.Plugins.UmaDevice;
}

export function isNativeAndroidApk(): boolean {
  return getNativeUmaPlugin() !== null;
}

export async function nativeToggleOverlay(enabled: boolean): Promise<{
  native: boolean;
  started?: boolean;
  needsPermission?: boolean;
  message?: string;
}> {
  const plugin = getNativeUmaPlugin();
  if (!plugin) return { native: false };
  try {
    if (enabled) {
      const res = await plugin.startFloatingOverlay();
      return { native: true, ...res };
    }
    await plugin.stopFloatingOverlay();
    return { native: true, started: false };
  } catch {
    return { native: false };
  }
}

export async function nativeOpenWallpaperPicker(): Promise<boolean> {
  const plugin = getNativeUmaPlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.openWallpaperPicker();
    return Boolean(res.opened);
  } catch {
    return false;
  }
}

export async function nativePlaceCall(phone: string): Promise<{ native: boolean; placed?: boolean }> {
  const plugin = getNativeUmaPlugin();
  if (!plugin) return { native: false };
  try {
    const res = await plugin.placeCall({ phone });
    return { native: true, placed: res.placed };
  } catch {
    return { native: false };
  }
}

export async function nativeSendWhatsApp(phone?: string, message?: string): Promise<boolean> {
  const plugin = getNativeUmaPlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.sendWhatsApp({ phone, message });
    return Boolean(res.opened);
  } catch {
    return false;
  }
}

export async function nativeOpenApp(app: string): Promise<boolean> {
  const plugin = getNativeUmaPlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.openApp({ app });
    return Boolean(res.opened);
  } catch {
    return false;
  }
}

export async function nativeToggleFlashlight(enabled: boolean): Promise<{ native: boolean; ok: boolean }> {
  const plugin = getNativeUmaPlugin();
  if (!plugin) return { native: false, ok: false };
  try {
    await plugin.toggleFlashlight({ enabled });
    return { native: true, ok: true };
  } catch {
    return { native: true, ok: false };
  }
}
