export const BACKEND_URL_STORAGE_KEY = 'uma_backend_url';

export class BackendUnavailableError extends Error {
  code = 'BACKEND_UNAVAILABLE' as const;

  constructor(message?: string) {
    super(
      message ||
        'APK abhi live AI backend server se connected nahi hai. Settings → Backend Server URL me apna deployed HTTPS server URL save karein.'
    );
    this.name = 'BackendUnavailableError';
  }
}

export function normalizeBackendUrl(raw: string | undefined | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z][a-zA-Z\d+\-]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return '';
  }
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

export function isNativeCapacitorApp(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
  };
  try {
    if (typeof w.Capacitor?.isNativePlatform === 'function') {
      return Boolean(w.Capacitor.isNativePlatform());
    }
    const platform = w.Capacitor?.getPlatform?.();
    return platform === 'android' || platform === 'ios';
  } catch {
    return false;
  }
}

export function getBackendBaseUrl(): string {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(BACKEND_URL_STORAGE_KEY);
      const normalized = normalizeBackendUrl(saved);
      if (normalized) return normalized;
    } catch {
      // ignore storage errors
    }
  }

  const envUrl =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_API_BASE_URL as string | undefined)
      : undefined;
  return normalizeBackendUrl(envUrl);
}

export function setBackendBaseUrl(raw: string): string {
  const normalized = normalizeBackendUrl(raw);
  if (typeof window !== 'undefined') {
    try {
      if (normalized) {
        window.localStorage.setItem(BACKEND_URL_STORAGE_KEY, normalized);
      } else {
        window.localStorage.removeItem(BACKEND_URL_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }
  return normalized;
}

export function apiUrl(apiPath: string): string {
  const cleanPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const base = getBackendBaseUrl();
  return base ? `${base}${cleanPath}` : cleanPath;
}

export async function readJsonResponse<T = Record<string, unknown>>(res: Response): Promise<T> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const rawText = await res.text();
  const looksLikeHtml =
    contentType.includes('text/html') ||
    /^\s*<!doctype\s+html/i.test(rawText) ||
    /^\s*<html[\s>]/i.test(rawText);

  if (looksLikeHtml) {
    throw new BackendUnavailableError();
  }

  if (!rawText.trim()) {
    return {} as T;
  }

  try {
    return JSON.parse(rawText) as T;
  } catch {
    throw new BackendUnavailableError(
      'Server se valid response nahi mila. Settings → Backend Server URL check karein.'
    );
  }
}

export function isBackendUnavailableError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof BackendUnavailableError) return true;
  if (typeof err === 'object' && (err as { code?: string }).code === 'BACKEND_UNAVAILABLE') {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /unexpected token\s*'<'|<!doctype|not valid json/i.test(msg);
}

export function getOfflineGreetingReply(input: string, bossName: string): string | null {
  const normalized = input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (
    /^(hi|hii|hiii|hello|hey|helo|namaste|namaskar|pranam|good morning|good afternoon|good evening|good night|hey uma|hi uma|hello uma|uma|kaise ho|kaisi ho|kya haal hai|kya chal raha hai)$/.test(
      normalized
    )
  ) {
    const name = bossName.trim() || 'Boss';
    if (/good morning/.test(normalized)) {
      return `Good morning ${name}! Abhi offline mode chal raha hai — math, timer, tasks, saree looks, tax/GST aur phone actions ready hain. Full AI chat ke liye Settings me Backend Server URL connect kar dena.`;
    }
    if (/good night/.test(normalized)) {
      return `Good night ${name}! Aapka offline mode aur saved memory safe hai. Kal milte hain!`;
    }
    if (/kaise|kaisi|haal|chal raha/.test(normalized)) {
      return `Main bilkul theek hoon ${name}! Abhi offline mode me hoon — aap math, tasks, timers, saree looks, WhatsApp, call ya flashlight command bol sakte ho. Live AI chat ke liye Settings me apna deployed Backend Server URL add kar dena.`;
    }
    return `Namaste ${name}! Main Uma hoon. Abhi offline mode me bhi math, timers, tasks, saree looks, tax/GST, WhatsApp, call aur flashlight kaam kar rahe hain. Live AI chat ke liye Settings → Backend Server URL connect kar dena.`;
  }
  return null;
}
