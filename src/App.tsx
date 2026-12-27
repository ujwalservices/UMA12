import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Download,
  Globe,
  Layers,
  LayoutGrid,
  Mic,
  Settings,
  Timer,
  WifiOff,
} from 'lucide-react';
import {
  apiUrl,
  getOfflineGreetingReply,
  isBackendUnavailableError,
  isNativeCapacitorApp,
  readJsonResponse,
} from './lib/apiBase';
import type {
  ActiveTimer,
  AiProviderId,
  AvatarMode,
  ChatMessage,
  OutfitId,
  ProviderStatusItem,
  QuickActionLink,
  SavedResearchReport,
  UmaContact,
  UmaMemoryItem,
  UmaProfile,
  VoiceLanguage,
  VoicePreset,
  WorkTask,
} from './types';
import { getOutfit } from './data/outfits';
import {
  buildCallUrl,
  buildSmsUrl,
  buildWhatsAppUrl,
  resolveContact,
  sanitizePhone,
} from './utils/contacts';
import {
  nativeOpenApp,
  nativePlaceCall,
  nativeSendWhatsApp,
  nativeToggleFlashlight,
  nativeToggleOverlay,
} from './utils/nativeBridge';
import { findTaskMatch } from './utils/offlineAgent';
import { parseDeviceCommand, type AppTab } from './utils/deviceCommands';
import {
  cleanTextForSpeech,
  formatMicError,
  pickBestIndianFemaleVoice,
} from './utils/voiceEngine';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { UmaWallpaperLayer } from './components/UmaWallpaperLayer';
import { PersonalizeMemoryPanel } from './components/PersonalizeMemoryPanel';
import { UmaAvatarStage } from './components/UmaAvatarStage';
import { AssistantChatPanel } from './components/AssistantChatPanel';
import { ResearchView } from './components/ResearchView';
import { SkillsView } from './components/SkillsView';
import { ArchitectureView } from './components/ArchitectureView';
import { TaxReportsView } from './components/TaxReportsView';
import { AppsBrowserHub, type AppsSubTab } from './components/AppsBrowserHub';
import { InstallApkModal } from './components/InstallApkModal';

const STORAGE_KEYS = {
  messages: 'uma_chat_messages_v1',
  reports: 'uma_research_reports_v1',
  skills: 'uma_completed_skills_v1',
  tasks: 'uma_work_tasks_v1',
  lang: 'uma_voice_lang_v1',
  voice: 'uma_voice_preset_v1',
  profile: 'uma_profile_v1',
  outfit: 'uma_outfit_v1',
  contacts: 'uma_contacts_v1',
  provider: 'uma_preferred_provider_v1',
};

const DEFAULT_PROFILE: UmaProfile = {
  bossName: 'Ujwal',
  bossTitle: 'Boss',
  autoPersonalize: true,
  preferredOutfit: 'royal',
  memories: [
    {
      id: 'mem_seed_boss',
      fact: 'Mera boss Ujwal hai — usse warmly aur action-oriented style me assist karna hai',
      source: 'self-learned',
      createdAt: 'Default',
    },
  ],
};

const DEFAULT_TASKS: WorkTask[] = [
  {
    id: 'task_seed_1',
    title: 'File monthly GST return',
    category: 'Tax',
    completed: false,
    createdAt: 'Today',
  },
  {
    id: 'task_seed_2',
    title: 'Review FY 2026-27 New vs Old tax deductions',
    category: 'Tax',
    completed: false,
    createdAt: 'Today',
  },
  {
    id: 'task_seed_3',
    title: 'Package Uma PWA with Bubblewrap into Android APK',
    category: 'Code',
    completed: false,
    createdAt: 'Today',
  },
];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function nowLabel(): string {
  return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

function playGentleChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.52);
  } catch {
    // audio context blocked
  }
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionResultEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    [index: number]: { transcript: string };
  }>;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; shortLabel: string; icon: React.ReactNode }> = [
  { id: 'assistant', label: 'Assistant', shortLabel: 'Home', icon: <Mic className="w-4 h-4" /> },
  { id: 'apps', label: 'Apps & Web', shortLabel: 'Apps', icon: <LayoutGrid className="w-4 h-4" /> },
  { id: 'research', label: 'Research', shortLabel: 'Web', icon: <Globe className="w-4 h-4" /> },
  { id: 'skills', label: 'Skills', shortLabel: 'Skills', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'architecture', label: 'Stack', shortLabel: 'Stack', icon: <Layers className="w-4 h-4" /> },
  { id: 'tax', label: 'Tax & Reports', shortLabel: 'Tax', icon: <Calculator className="w-4 h-4" /> },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('assistant');
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    loadJson<ChatMessage[]>(STORAGE_KEYS.messages, [])
  );
  const [reports, setReports] = useState<SavedResearchReport[]>(() =>
    loadJson<SavedResearchReport[]>(STORAGE_KEYS.reports, [])
  );
  const [completedSkillIds, setCompletedSkillIds] = useState<string[]>(() =>
    loadJson<string[]>(STORAGE_KEYS.skills, [])
  );
  const [tasks, setTasks] = useState<WorkTask[]>(() =>
    loadJson<WorkTask[]>(STORAGE_KEYS.tasks, DEFAULT_TASKS)
  );
  const [language, setLanguage] = useState<VoiceLanguage>(() =>
    loadJson<VoiceLanguage>(STORAGE_KEYS.lang, 'hinglish')
  );
  const [voicePreset, setVoicePreset] = useState<VoicePreset>(() =>
    loadJson<VoicePreset>(STORAGE_KEYS.voice, 'Zephyr')
  );
  const [profile, setProfile] = useState<UmaProfile>(() =>
    loadJson<UmaProfile>(STORAGE_KEYS.profile, DEFAULT_PROFILE)
  );
  const [outfitId, setOutfitId] = useState<OutfitId>(() =>
    loadJson<OutfitId>(STORAGE_KEYS.outfit, 'royal')
  );
  const [contacts, setContacts] = useState<UmaContact[]>(() =>
    loadJson<UmaContact[]>(STORAGE_KEYS.contacts, [])
  );
  const [preferredProvider, setPreferredProvider] = useState<AiProviderId>(() =>
    loadJson<AiProviderId>(STORAGE_KEYS.provider, 'auto')
  );
  const [providerStatuses, setProviderStatuses] = useState<ProviderStatusItem[]>([]);

  const [wallpaperMode, setWallpaperMode] = useState(false);
  const [personalizeOpen, setPersonalizeOpen] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [mouthLevel, setMouthLevel] = useState(0);

  const [avatarMode, setAvatarMode] = useState<AvatarMode>('idle');
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speakReplies, setSpeakReplies] = useState(true);
  const [chatLoading, setChatLoading] = useState(false);
  const [deviceLogs, setDeviceLogs] = useState<string[]>([]);
  const [installModalOpen, setInstallModalOpen] = useState(false);

  const [activeTimer, setActiveTimer] = useState<ActiveTimer | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [timerToast, setTimerToast] = useState('');

  const [pendingResearchTopic, setPendingResearchTopic] = useState<string>('');
  const [taxIncomeOverride, setTaxIncomeOverride] = useState<number | null>(null);
  const [initialAppsSubTab, setInitialAppsSubTab] = useState<AppsSubTab | undefined>(undefined);
  const [initialBrowseInput, setInitialBrowseInput] = useState<string | undefined>(undefined);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsClientCacheRef = useRef<Map<string, string>>(new Map());
  const availableVoicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const ttsReqIdRef = useRef(0);
  const ttsCooldownUntilRef = useRef(0);
  const baseMotionRef = useRef<'idle' | 'dancing'>('idle');
  const waveTimerRef = useRef<number | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void>; addEventListener?: (e: string, fn: () => void) => void } | null>(null);

  // Preload browser SpeechSynthesis voices early (Chrome/Android return [] on first call)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      try {
        availableVoicesRef.current = window.speechSynthesis.getVoices();
      } catch {
        // ignore
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, []);

  const pwa = usePWAInstall();
  const isOnline = useOnlineStatus();

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    );

  // Sync dynamic CSS theme accent to active saree outfit
  useEffect(() => {
    const outfit = getOutfit(outfitId);
    document.documentElement.style.setProperty('--uma-accent', outfit.accentHex);
    document.documentElement.style.setProperty('--uma-glow', outfit.glowRgba);
    try {
      window.localStorage.setItem(STORAGE_KEYS.outfit, JSON.stringify(outfitId));
    } catch {
      // ignore
    }
  }, [outfitId]);

  // Subtle auto-personalization when switching to Tax/Code tab if enabled
  useEffect(() => {
    if (!profile.autoPersonalize) return;
    if (activeTab === 'tax' && outfitId !== 'emerald') {
      setOutfitId('emerald');
    }
  }, [activeTab, outfitId, profile.autoPersonalize]);

  // Persist user data locally for offline PWA readiness
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.messages, JSON.stringify(messages.slice(-40)));
    } catch {
      // storage full
    }
  }, [messages]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.reports, JSON.stringify(reports.slice(0, 20)));
    } catch {
      // ignore
    }
  }, [reports]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.skills, JSON.stringify(completedSkillIds));
    } catch {
      // ignore
    }
  }, [completedSkillIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(tasks));
    } catch {
      // ignore
    }
  }, [tasks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.lang, JSON.stringify(language));
    } catch {
      // ignore
    }
  }, [language]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.voice, JSON.stringify(voicePreset));
    } catch {
      // ignore
    }
  }, [voicePreset]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, [profile]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.contacts, JSON.stringify(contacts));
    } catch {
      // ignore
    }
  }, [contacts]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.provider, JSON.stringify(preferredProvider));
    } catch {
      // ignore
    }
  }, [preferredProvider]);

  const [backendTick, setBackendTick] = useState(0);
  const nativeApp = isNativeCapacitorApp();

  useEffect(() => {
    let active = true;
    fetch(apiUrl('/api/providers'))
      .then((r) => (r.ok ? readJsonResponse<{ providers?: ProviderStatusItem[] }>(r) : null))
      .then((data) => {
        if (active && Array.isArray(data?.providers)) {
          setProviderStatuses(data.providers as ProviderStatusItem[]);
        }
      })
      .catch(() => {
        // Offline or APK without backend URL — keep existing state
      });
    return () => {
      active = false;
    };
  }, [personalizeOpen, backendTick]);

  // Speech-reactive lip-sync pulse while Uma is speaking
  useEffect(() => {
    if (avatarMode !== 'speaking') {
      setMouthLevel(0);
      return;
    }
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      const energy =
        0.35 +
        0.32 * Math.abs(Math.sin(t * 9.5)) +
        0.23 * Math.abs(Math.sin(t * 15.2 + 0.8)) +
        0.1 * Math.sin(t * 3.1);
      setMouthLevel(Math.max(0.15, Math.min(1, energy)));
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [avatarMode]);

  useEffect(() => {
    return () => {
      if (waveTimerRef.current) window.clearTimeout(waveTimerRef.current);
      wakeLockRef.current?.release?.().catch(() => {});
    };
  }, []);

  const appendDeviceLog = useCallback((entry: string) => {
    setDeviceLogs((prev) => [`${nowLabel()} · ${entry}`, ...prev].slice(0, 6));
  }, []);

  const stopSpeaking = useCallback(() => {
    ttsReqIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setAvatarMode((m) => (m === 'speaking' ? baseMotionRef.current : m));
  }, []);

  const speakWithBrowserFallback = useCallback(
    (plain: string, reasonNote?: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setAvatarMode(baseMotionRef.current);
        setVoiceNote('Audio playback unavailable in this browser.');
        return;
      }
      try {
        window.speechSynthesis.cancel();
        // Chrome/Android quirk: resume paused queue before speaking
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }

        const utt = new SpeechSynthesisUtterance(plain);
        const voices =
          availableVoicesRef.current.length > 0
            ? availableVoicesRef.current
            : window.speechSynthesis.getVoices();
        const preferred = pickBestIndianFemaleVoice(voices, language);
        if (preferred) {
          utt.voice = preferred;
          utt.lang = preferred.lang;
        } else {
          utt.lang = language === 'en-IN' ? 'en-IN' : 'hi-IN';
        }
        // Natural young Indian female cadence
        utt.pitch = voicePreset === 'Kore' ? 1.06 : 1.12;
        utt.rate = voicePreset === 'Kore' ? 0.96 : 1.01;
        utt.onstart = () => {
          if (baseMotionRef.current !== 'dancing') setAvatarMode('speaking');
        };
        utt.onend = () => {
          setAvatarMode(baseMotionRef.current);
          setVoiceNote(reasonNote ? reasonNote : '');
        };
        utt.onerror = () => {
          setAvatarMode(baseMotionRef.current);
          setVoiceNote('Voice playback blocked by browser — tap Test again.');
        };
        window.speechSynthesis.speak(utt);
        setVoiceNote(
          reasonNote ||
            (preferred ? `Device voice: ${preferred.name.split(' - ')[0]}` : 'Using device Indian female voice.')
        );
      } catch {
        setAvatarMode(baseMotionRef.current);
        setVoiceNote('Voice playback unavailable right now.');
      }
    },
    [language, voicePreset]
  );

  const speakText = useCallback(
    async (rawText: string) => {
      stopSpeaking();
      const reqId = ttsReqIdRef.current;
      const plain = cleanTextForSpeech(rawText, 850);
      if (!plain) return;

      // Unlock HTML5 Audio synchronously on the click gesture so async play() isn't blocked by mobile autoplay rules
      let audioEl: HTMLAudioElement;
      try {
        audioEl = new Audio();
        audioEl.preload = 'auto';
        audioRef.current = audioEl;
      } catch {
        speakWithBrowserFallback(plain);
        return;
      }

      const cacheKey = `${voicePreset}|${language === 'en-IN' ? 'en-IN' : 'hi-IN'}|${plain}`;
      const cachedUrl = ttsClientCacheRef.current.get(cacheKey);
      if (cachedUrl) {
        if (baseMotionRef.current !== 'dancing') setAvatarMode('speaking');
        setVoiceNote(
          voicePreset === 'Zephyr' ? 'Playing: Warm & Cheerful voice' : 'Playing: Soft & Calm voice'
        );
        audioEl.src = cachedUrl;
        audioEl.onended = () => {
          if (ttsReqIdRef.current !== reqId) return;
          setAvatarMode(baseMotionRef.current);
          setVoiceNote('');
        };
        audioEl.onerror = () => {
          if (ttsReqIdRef.current !== reqId) return;
          speakWithBrowserFallback(plain);
        };
        try {
          await audioEl.play();
          return;
        } catch {
          speakWithBrowserFallback(plain);
          return;
        }
      }

      if (Date.now() < ttsCooldownUntilRef.current) {
        speakWithBrowserFallback(plain, 'Neural limit full — using device Indian female voice.');
        return;
      }

      if (baseMotionRef.current !== 'dancing') setAvatarMode('speaking');
      setVoiceNote('Preparing natural Indian female voice...');

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 11000);

      try {
        const res = await fetch(apiUrl('/api/tts'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: plain, language, voice: voicePreset }),
          signal: controller.signal,
        });
        window.clearTimeout(timeoutId);
        if (ttsReqIdRef.current !== reqId) return;

        const data = await readJsonResponse<{
          fallback?: boolean;
          audioBase64?: string;
          mimeType?: string;
          code?: string;
        }>(res).catch(() => ({} as { fallback?: boolean; audioBase64?: string; mimeType?: string; code?: string }));
        if (!res.ok || data?.fallback || !data?.audioBase64) {
          if (res.status === 429 || data?.code === 'TTS_QUOTA_EXCEEDED') {
            ttsCooldownUntilRef.current = Date.now() + 3 * 60 * 1000;
          }
          const note =
            res.status === 429 || data?.code === 'TTS_QUOTA_EXCEEDED'
              ? 'Neural limit full — using device Indian female voice.'
              : 'Using device Indian female voice.';
          speakWithBrowserFallback(plain, note);
          return;
        }

        const dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
        ttsClientCacheRef.current.set(cacheKey, dataUrl);
        if (ttsClientCacheRef.current.size > 25) {
          const oldest = ttsClientCacheRef.current.keys().next().value;
          if (oldest) ttsClientCacheRef.current.delete(oldest);
        }

        audioEl.src = dataUrl;
        audioEl.onended = () => {
          if (ttsReqIdRef.current !== reqId) return;
          setAvatarMode(baseMotionRef.current);
          setVoiceNote('');
        };
        audioEl.onerror = () => {
          if (ttsReqIdRef.current !== reqId) return;
          speakWithBrowserFallback(plain);
        };
        await audioEl.play();
        setVoiceNote(
          voicePreset === 'Zephyr' ? 'Playing: Warm & Cheerful voice' : 'Playing: Soft & Calm voice'
        );
      } catch {
        window.clearTimeout(timeoutId);
        if (ttsReqIdRef.current !== reqId) return;
        speakWithBrowserFallback(plain, 'Offline/busy — using device Indian female voice.');
      }
    },
    [language, speakWithBrowserFallback, stopSpeaking, voicePreset]
  );

  // Countdown timer ticker
  useEffect(() => {
    if (!activeTimer) {
      setRemainingSeconds(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((activeTimer.endsAt - Date.now()) / 1000));
      setRemainingSeconds(rem);
      if (rem === 0) {
        const finishedLabel = activeTimer.label;
        setActiveTimer(null);
        playGentleChime();
        const alertMsg = `${profile.bossName}, aapka **${finishedLabel}** timer complete ho gaya hai!`;
        setTimerToast(`${profile.bossName}, ${finishedLabel} timer done!`);
        window.setTimeout(() => setTimerToast(''), 5500);
        setMessages((prev) => [
          ...prev,
          {
            id: `timer_${Date.now()}`,
            role: 'assistant',
            text: alertMsg,
            timestamp: nowLabel(),
            commandExecuted: 'Offline timer finished',
          },
        ]);
        if (speakReplies) speakText(alertMsg);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeTimer, profile.bossName, speakReplies, speakText]);

  const handlePreviewVoice = useCallback(() => {
    const name = profile.bossName || 'Ujwal';
    const sample =
      language === 'en-IN'
        ? `Hey ${name}! I'm Uma. Tell me what you want to finish, calculate, or build together today!`
        : language === 'hi-IN'
        ? `नमस्ते ${name}! मैं उमा हूँ। बताओ आज तुम्हारे लिए क्या काम पूरा करूँ — कोडिंग, टैक्स, या कुछ रिसर्च?`
        : `Hey ${name}! Main Uma hoon. Batao boss, aaj kya kaam karna hai — saree look change karoon ya seedha kaam shuru karein?`;
    speakText(sample);
  }, [language, profile.bossName, speakText]);

  const handleAddTask = useCallback((title: string, category: WorkTask['category']) => {
    setTasks((prev) => [
      {
        id: `task_${Date.now()}`,
        title,
        category,
        completed: false,
        createdAt: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      },
      ...prev,
    ]);
  }, []);

  const handleAddMemory = useCallback((fact: string, source: 'boss' | 'self-learned') => {
    const clean = fact.trim();
    if (!clean) return;
    setProfile((prev) => {
      if (prev.memories.some((m) => m.fact.toLowerCase() === clean.toLowerCase())) {
        return prev;
      }
      const nextItem: UmaMemoryItem = {
        id: `mem_${Date.now()}`,
        fact: clean,
        source,
        createdAt: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      };
      return {
        ...prev,
        memories: [nextItem, ...prev.memories].slice(0, 40),
      };
    });
  }, []);

  const handleSelectOutfit = useCallback(
    (id: OutfitId) => {
      setOutfitId(id);
      setProfile((prev) => ({ ...prev, preferredOutfit: id }));
      appendDeviceLog(`Look changed: ${getOutfit(id).name}`);
    },
    [appendDeviceLog]
  );

  const handleAddContact = useCallback((contact: Omit<UmaContact, 'id'>) => {
    setContacts((prev) => [
      {
        id: `cnt_${Date.now()}`,
        name: contact.name,
        relation: contact.relation,
        phone: contact.phone,
      },
      ...prev,
    ]);
  }, []);

  const handleDeleteContact = useCallback((id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const handleToggleDance = useCallback(() => {
    if (waveTimerRef.current) {
      window.clearTimeout(waveTimerRef.current);
      waveTimerRef.current = null;
    }
    setAvatarMode((prev) => {
      const next: 'idle' | 'dancing' = prev === 'dancing' ? 'idle' : 'dancing';
      baseMotionRef.current = next;
      appendDeviceLog(next === 'dancing' ? 'Uma started dancing' : 'Dance stopped');
      return next;
    });
  }, [appendDeviceLog]);

  const handleWave = useCallback(() => {
    if (waveTimerRef.current) window.clearTimeout(waveTimerRef.current);
    setAvatarMode('wave');
    appendDeviceLog('Uma waved hello');
    waveTimerRef.current = window.setTimeout(() => {
      setAvatarMode((m) => (m === 'wave' ? baseMotionRef.current : m));
    }, 3200);
  }, [appendDeviceLog]);

  const handleToggleWakeLock = useCallback(async () => {
    if (wakeLockActive && wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // ignore
      }
      wakeLockRef.current = null;
      setWakeLockActive(false);
      appendDeviceLog('Screen wake lock released');
      return;
    }
    const nav = navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void>; addEventListener?: (e: string, fn: () => void) => void }> };
    };
    if (!nav.wakeLock) {
      appendDeviceLog('Keep-awake unavailable here');
      return;
    }
    try {
      const lock = await nav.wakeLock.request('screen');
      wakeLockRef.current = lock;
      setWakeLockActive(true);
      appendDeviceLog('Screen kept awake for floating Uma');
      lock.addEventListener?.('release', () => {
        setWakeLockActive(false);
        wakeLockRef.current = null;
      });
    } catch {
      setWakeLockActive(false);
      appendDeviceLog('Screen wake lock blocked');
    }
  }, [appendDeviceLog, wakeLockActive]);

  const executeLocalCommand = useCallback(
    async (
      text: string
    ): Promise<{ handled: boolean; summary: string; reply?: string; actions?: QuickActionLink[] }> => {
      const cmd = parseDeviceCommand(text, outfitId);
      if (cmd.type === 'none') return { handled: false, summary: '' };

      appendDeviceLog(cmd.label);
      const boss = profile.bossName || 'Ujwal';

      if (cmd.type === 'wallpaper_mode') {
        const on = cmd.payload === 'on';
        setWallpaperMode(on);
        const overlayRes = await nativeToggleOverlay(on);
        const extra = overlayRes.native
          ? overlayRes.needsPermission
            ? ' (Android Settings me *Display over other apps* enable kar do, phir Uma sab apps ke upar float karegi!)'
            : on
            ? ' (Native floating overlay bhi active ho gaya!)'
            : ' (Native overlay band kar diya.)'
          : '';
        return {
          handled: true,
          summary: cmd.label,
          reply: on
            ? `Wallpaper Mode on kar diya ${boss}! Main poori screen par float kar rahi hoon — jab wapas kaam karna ho to **Workspace** par tap karna.${extra}`
            : `Welcome back to workspace, ${boss}!${extra}`,
        };
      }

      if (cmd.type === 'dance') {
        if (waveTimerRef.current) {
          window.clearTimeout(waveTimerRef.current);
          waveTimerRef.current = null;
        }
        baseMotionRef.current = 'dancing';
        setAvatarMode('dancing');
        return {
          handled: true,
          summary: 'Dancing live!',
          reply: `Dekho ${boss}, main aapke liye live dance kar rahi hoon! Full view ke liye **Wallpaper** dabao ya rokne ke liye *"stop dancing"* bolo.`,
        };
      }

      if (cmd.type === 'wave') {
        handleWave();
        return {
          handled: true,
          summary: 'Waved hello',
          reply: `Hii ${boss}! Kaise ho? Batao aaj kya mast kaam karein?`,
        };
      }

      if (cmd.type === 'stop_motion') {
        if (waveTimerRef.current) {
          window.clearTimeout(waveTimerRef.current);
          waveTimerRef.current = null;
        }
        baseMotionRef.current = 'idle';
        setAvatarMode('idle');
        return {
          handled: true,
          summary: 'Idle float',
          reply: `Theek hai ${boss}, main phir se shaanti se float kar rahi hoon.`,
        };
      }

      if (cmd.type === 'change_outfit' && cmd.outfitId) {
        const picked = getOutfit(cmd.outfitId);
        handleSelectOutfit(picked.id);
        return {
          handled: true,
          summary: `Wore ${picked.name}`,
          reply: `Lo ${boss}, maine **${picked.name}** (${picked.fabric}) pehen liya hai! ${picked.selfPickReason}`,
        };
      }

      if (cmd.type === 'learn_memory' && cmd.payload) {
        handleAddMemory(cmd.payload, 'self-learned');
        return {
          handled: true,
          summary: 'Saved to memory',
          reply: `Hamesha yaad rakhungi ${boss}: **“${cmd.payload}”**. Maine isse apni Memory Bank me save kar liya hai!`,
        };
      }

      if (cmd.type === 'recall_memory') {
        if (profile.memories.length === 0) {
          return {
            handled: true,
            summary: 'Memory empty',
            reply: `Abhi meri Memory Bank khaali hai ${boss}. Bolo **“Yaad rakhna …”** aur main save kar loongi!`,
          };
        }
        const bullets = profile.memories
          .slice(0, 8)
          .map((m) => `- ${m.fact}`)
          .join('\n');
        return {
          handled: true,
          summary: `${profile.memories.length} memories`,
          reply: `Mujhe yeh sab yaad hai ${boss}:\n\n${bullets}`,
        };
      }

      if (cmd.type === 'complete_task' && cmd.payload) {
        const match = findTaskMatch(tasks, cmd.payload);
        if (!match) {
          return {
            handled: true,
            summary: 'No matching task',
            reply: `Mujhe **“${cmd.payload}”** se milta koi pending task nahi mila ${boss}. Batao naya task add karoon kya?`,
          };
        }
        setTasks((prev) =>
          prev.map((t) => (t.id === match.id ? { ...t, completed: true } : t))
        );
        return {
          handled: true,
          summary: `Completed: ${match.title}`,
          reply: `Shabaash ${boss}! Maine **“${match.title}”** ko **done** mark kar diya hai.`,
        };
      }

      if (cmd.type === 'list_tasks') {
        const open = tasks.filter((t) => !t.completed);
        const doneCount = tasks.length - open.length;
        if (open.length === 0) {
          return {
            handled: true,
            summary: `${doneCount} done`,
            reply: `Saare tasks complete ho gaye ${boss}! (${doneCount} done).`,
          };
        }
        const lines = open.slice(0, 8).map((t) => `- [ ] ${t.title} *(${t.category})*`).join('\n');
        return {
          handled: true,
          summary: `${open.length} pending`,
          reply: `Aapke **${open.length} pending** tasks hain (${doneCount} already done), ${boss}:\n\n${lines}`,
        };
      }

      if (cmd.type === 'offline_math' && cmd.payload && typeof cmd.amount === 'number') {
        return {
          handled: true,
          summary: 'Calculated offline',
          reply: `Bina internet instant hisaab, ${boss}:\n\n**${cmd.payload} = ${cmd.amount.toLocaleString('en-IN')}**`,
        };
      }

      if (cmd.type === 'offline_time') {
        const now = new Date();
        const t = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const d = now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        return {
          handled: true,
          summary: 'Checked local clock',
          reply: `Abhi **${t}** hua hai ${boss} — ${d}.`,
        };
      }

      if (cmd.type === 'start_timer' && cmd.amount && cmd.payload) {
        setActiveTimer({
          id: `tmr_${Date.now()}`,
          label: cmd.payload,
          endsAt: Date.now() + cmd.amount * 1000,
          totalSeconds: cmd.amount,
        });
        return {
          handled: true,
          summary: cmd.label,
          reply: `Timer set kar diya ${boss}! **${cmd.payload}** complete hote hi main chime bajakar yaad dila doongi (offline bhi kaam karega).`,
        };
      }

      if (cmd.type === 'open_hub') {
        const sub: AppsSubTab =
          cmd.target === 'microsoft' || cmd.target === 'browser' ? cmd.target : 'google';
        setInitialAppsSubTab(sub);
        setActiveTab('apps');
        return {
          handled: true,
          summary: cmd.label,
          reply: `Done ${boss} — **${cmd.label}** open kar diya!`,
        };
      }

      if (cmd.type === 'web_surf' && cmd.payload) {
        setInitialAppsSubTab('browser');
        setInitialBrowseInput(cmd.payload);
        setActiveTab('apps');
        return {
          handled: true,
          summary: cmd.label,
          reply: `Web Browser me **“${cmd.payload}”** khol diya ${boss} — **Surf Web / Read Page** dabao live explore karne ke liye!`,
        };
      }

      if (cmd.type === 'navigate' && cmd.targetTab) {
        setActiveTab(cmd.targetTab);
        return {
          handled: true,
          summary: cmd.label,
          reply: `Done ${boss} — ${cmd.label}.`,
        };
      }

      if (cmd.type === 'install_guide') {
        setInstallModalOpen(true);
        return {
          handled: true,
          summary: cmd.label,
          reply: 'Opened the Android PWA install and native APK build guide.',
        };
      }

      if (cmd.type === 'toggle_voice') {
        const on = cmd.payload === 'on';
        setSpeakReplies(on);
        if (!on) stopSpeaking();
        return {
          handled: true,
          summary: cmd.label,
          reply: on ? `Voice on kar di ${boss}! Ab main bolkar reply karungi.` : `Theek hai ${boss}, voice mute kar di.`,
        };
      }

      if (cmd.type === 'add_task' && cmd.payload) {
        handleAddTask(cmd.payload, /tax|gst|itr/i.test(cmd.payload) ? 'Tax' : 'Work');
        return {
          handled: true,
          summary: cmd.label,
          reply: `Saved in your checklist ${boss}: **${cmd.payload}**. Complete hone par bas bol dena *"ho gaya"*!`,
        };
      }

      if (cmd.type === 'tax_estimate' && cmd.amount) {
        setTaxIncomeOverride(cmd.amount);
        setActiveTab('tax');
        return {
          handled: true,
          summary: cmd.label,
          reply: `Opened **Tax & Reports** and updated Annual Income to **₹${(cmd.amount / 100_000).toFixed(2)} Lakh**, ${boss}.`,
        };
      }

      if (cmd.type === 'research' && cmd.payload) {
        setPendingResearchTopic(cmd.payload);
        setActiveTab('research');
        return {
          handled: true,
          summary: cmd.label,
          reply: `Opened **Research** with topic: *${cmd.payload}*. Click **Run Research** for live cited results.`,
        };
      }

      if (cmd.type === 'battery_status') {
        const nav = navigator as unknown as {
          getBattery?: () => Promise<{ level: number; charging: boolean }>;
        };
        if (typeof nav.getBattery === 'function') {
          try {
            const b = await nav.getBattery();
            const pct = Math.round(b.level * 100);
            const msg = `${boss}, battery abhi **${pct}%** hai (${b.charging ? 'charging' : 'on battery'}).`;
            appendDeviceLog(`Battery: ${pct}% (${b.charging ? 'charging' : 'discharging'})`);
            return { handled: true, summary: `Battery ${pct}%`, reply: msg };
          } catch {
            // fallback
          }
        }
        return {
          handled: true,
          summary: 'Battery API unavailable',
          reply: 'Battery status API is blocked by this browser. It works natively in Android Chrome or inside the Capacitor APK.',
        };
      }

      if (cmd.type === 'share_app') {
        if (navigator.share) {
          try {
            await navigator.share({
              title: 'Uma — Voice AI Assistant',
              text: 'Voice-controlled AI assistant with live saree wallpaper, coding, tax tools, and offline tasks.',
              url: window.location.href,
            });
            return { handled: true, summary: 'Shared via device sheet', reply: 'Opened the device share menu.' };
          } catch {
            return { handled: true, summary: 'Share cancelled', reply: 'Share action was cancelled.' };
          }
        }
        try {
          await navigator.clipboard.writeText(window.location.href);
          return { handled: true, summary: 'Copied app URL', reply: `Link clipboard me copy kar diya ${boss}!` };
        } catch {
          return { handled: true, summary: 'Share unavailable', reply: 'Copy the browser address bar link to share Uma.' };
        }
      }

      if (cmd.type === 'flashlight') {
        const enable = cmd.payload === 'on';
        const res = await nativeToggleFlashlight(enable);
        if (res.native && res.ok) {
          return {
            handled: true,
            summary: enable ? 'Flashlight ON' : 'Flashlight OFF',
            reply: `Done ${boss}! Torch **${enable ? 'ON' : 'OFF'}** kar di.`,
          };
        }
        return {
          handled: true,
          summary: 'Requires native APK',
          reply: `Hardware flashlight control browser/PWA me locked hota hai, ${boss}. **Install App → Option 03 (Capacitor APK)** build karke install karo — phir yeh seedha phone ki torch control karega!`,
        };
      }

      if (cmd.type === 'whatsapp') {
        const rawTarget = (cmd.target || '').trim();
        const isPhone = rawTarget && rawTarget.replace(/\D/g, '').length >= 7;
        const contact = !isPhone && rawTarget ? resolveContact(contacts, rawTarget) : null;
        const phone = isPhone ? sanitizePhone(rawTarget) : contact?.phone;
        const href = buildWhatsAppUrl(phone, cmd.payload);

        if (phone || !rawTarget) {
          const openedNatively = await nativeSendWhatsApp(phone, cmd.payload);
          if (openedNatively) {
            return {
              handled: true,
              summary: 'Opened WhatsApp (Native)',
              reply: `Seedha WhatsApp open kar diya ${boss}${contact ? ` **${contact.name}** ke liye` : ''}!`,
            };
          }
        }

        if (rawTarget && !isPhone && !contact) {
          return {
            handled: true,
            summary: 'Contact not saved',
            reply: `Maine WhatsApp message ready kar diya hai ${boss}${cmd.payload ? `: **“${cmd.payload}”**` : ''}. Par **${rawTarget}** ka number abhi saved nahi hai — **Looks → Quick Contacts** me number add kar do to seedha unki chat khul jayegi!`,
            actions: [{ label: 'Open WhatsApp', href, kind: 'whatsapp' }],
          };
        }

        const label = contact
          ? `WhatsApp ${contact.name}`
          : isPhone
          ? `WhatsApp ${phone}`
          : 'Open WhatsApp';

        return {
          handled: true,
          summary: cmd.label,
          reply: contact
            ? `Done ${boss}! **${contact.name}** (${contact.relation})${cmd.payload ? ` ke liye *“${cmd.payload}”*` : ''} ready hai — neeche tap karte hi WhatsApp khul jayega.`
            : isPhone
            ? `**${phone}**${cmd.payload ? ` ke liye *“${cmd.payload}”*` : ''} WhatsApp par ready hai, ${boss}!`
            : `WhatsApp launch karne ke liye neeche button par tap karo, ${boss}${cmd.payload ? ` (message: *“${cmd.payload}”*)` : ''}.`,
          actions: [
            { label, href, kind: 'whatsapp' },
            ...(phone ? [{ label: `Call ${contact ? contact.name : phone}`, href: buildCallUrl(phone), kind: 'call' as const }] : []),
          ],
        };
      }

      if (cmd.type === 'sms') {
        const rawTarget = (cmd.target || '').trim();
        const isPhone = rawTarget && rawTarget.replace(/\D/g, '').length >= 7;
        const contact = !isPhone && rawTarget ? resolveContact(contacts, rawTarget) : null;
        const phone = isPhone ? sanitizePhone(rawTarget) : contact?.phone;
        if (!phone) {
          return {
            handled: true,
            summary: 'Contact not saved',
            reply: `**${rawTarget || 'Unka'}** phone number abhi save nahi hai ${boss}. **Looks → Quick Contacts** me number save kar do to SMS offline bhi turant ready ho jayega!`,
          };
        }
        return {
          handled: true,
          summary: cmd.label,
          reply: `SMS ready hai **${contact ? contact.name : phone}** ke liye, ${boss}!`,
          actions: [
            { label: `Send SMS to ${contact ? contact.name : phone}`, href: buildSmsUrl(phone, cmd.payload), kind: 'sms' },
          ],
        };
      }

      if (cmd.type === 'call_contact' && cmd.target) {
        const contact = resolveContact(contacts, cmd.target);
        if (!contact) {
          return {
            handled: true,
            summary: 'Contact not saved',
            reply: `Mujhe **${cmd.target}** ka number abhi nahi mila ${boss}. **Looks → Quick Contacts** me ek baar save kar do, phir online ya offline turant call link bana doongi!`,
          };
        }
        const nativeCall = await nativePlaceCall(contact.phone);
        if (nativeCall.native) {
          return {
            handled: true,
            summary: `Calling ${contact.name} (Native)`,
            reply: `${contact.name} (${contact.phone}) ko ${nativeCall.placed ? 'direct call laga rahi hoon' : 'dialer me khol diya'}, ${boss}!`,
          };
        }
        return {
          handled: true,
          summary: `Call ${contact.name}`,
          reply: `Ready to call **${contact.name}** (${contact.relation} · ${contact.phone}), ${boss}! Browser security ke wajah se direct call ke liye neeche button par tap karo.`,
          actions: [
            { label: `Call ${contact.name}`, href: buildCallUrl(contact.phone), kind: 'call' },
            { label: `WhatsApp ${contact.name}`, href: buildWhatsAppUrl(contact.phone), kind: 'whatsapp' },
          ],
        };
      }

      if (cmd.type === 'open_app' && cmd.target) {
        const appKey = cmd.target.toLowerCase();
        if (!cmd.payload) {
          const openedNatively = await nativeOpenApp(appKey);
          if (openedNatively) {
            return {
              handled: true,
              summary: `Opened ${cmd.target} (Native)`,
              reply: `${cmd.target} app seedha open kar diya, ${boss}!`,
            };
          }
        }
        const query = cmd.payload ? encodeURIComponent(cmd.payload) : '';
        const appMap: Record<string, { label: string; href: string }> = {
          youtube: {
            label: cmd.payload ? `Play on YouTube: ${cmd.payload}` : 'Open YouTube',
            href: query ? `https://www.youtube.com/results?search_query=${query}` : 'https://www.youtube.com/',
          },
          maps: { label: 'Open Google Maps', href: 'https://maps.google.com/' },
          'google maps': { label: 'Open Google Maps', href: 'https://maps.google.com/' },
          instagram: { label: 'Open Instagram', href: 'https://www.instagram.com/' },
          gmail: { label: 'Open Gmail', href: 'https://mail.google.com/' },
          calendar: { label: 'Open Google Calendar', href: 'https://calendar.google.com/' },
          spotify: { label: 'Open Spotify', href: 'https://open.spotify.com/' },
        };
        const target = appMap[appKey];
        if (target) {
          return {
            handled: true,
            summary: target.label,
            reply: `Lo ${boss}, **${target.label}** ready hai — neeche tap karte hi khul jayega!`,
            actions: [{ label: target.label, href: target.href, kind: 'app' }],
          };
        }
      }

      if (cmd.type === 'dial' && cmd.payload) {
        const nativeCall = await nativePlaceCall(cmd.payload);
        if (nativeCall.native) {
          return {
            handled: true,
            summary: `Calling ${cmd.payload} (Native)`,
            reply: `${cmd.payload} ko ${nativeCall.placed ? 'direct call laga rahi hoon' : 'dialer me khol diya'}, ${boss}!`,
          };
        }
        return {
          handled: true,
          summary: cmd.label,
          reply: `Ready to dial **${cmd.payload}**, ${boss}! Tap below to open phone dialer.`,
          actions: [
            { label: `Call ${cmd.payload}`, href: buildCallUrl(cmd.payload), kind: 'call' },
            { label: `WhatsApp ${cmd.payload}`, href: buildWhatsAppUrl(cmd.payload), kind: 'whatsapp' },
          ],
        };
      }

      if (cmd.type === 'email' && cmd.payload) {
        return {
          handled: true,
          summary: cmd.label,
          reply: `Ready to email **${cmd.payload}**, ${boss}!`,
          actions: [{ label: `Email ${cmd.payload}`, href: `mailto:${cmd.payload}`, kind: 'email' }],
        };
      }

      return { handled: false, summary: '' };
    },
    [
      appendDeviceLog,
      contacts,
      handleAddMemory,
      handleAddTask,
      handleSelectOutfit,
      handleWave,
      outfitId,
      profile.bossName,
      profile.memories,
      stopSpeaking,
      tasks,
    ]
  );

  const sendMessage = useCallback(
    async (
      text: string,
      attachment?: { base64: string; mimeType: string; previewUrl: string }
    ) => {
      const clean = text.trim();
      if (!clean && !attachment) return;

      const userMsg: ChatMessage = {
        id: `u_${Date.now()}`,
        role: 'user',
        text: clean || 'Analyze this attached image.',
        timestamp: nowLabel(),
        imagePreview: attachment?.previewUrl,
      };
      setMessages((prev) => [...prev, userMsg]);

      // 1. Check deterministic local/offline command first
      if (!attachment && clean) {
        const localResult = await executeLocalCommand(clean);
        if (localResult.handled && localResult.reply) {
          const replyMsg: ChatMessage = {
            id: `a_${Date.now()}`,
            role: 'assistant',
            text: localResult.reply,
            timestamp: nowLabel(),
            commandExecuted: localResult.summary,
            actions: localResult.actions,
          };
          setMessages((prev) => [...prev, replyMsg]);
          if (speakReplies) speakText(localResult.reply);
          return;
        }
      }

      // 2. Call server-side Gemini Interactions API (gemini-helium)
      setChatLoading(true);
      setAvatarMode('thinking');
      try {
        const historyPayload = messages.slice(-8).map((m) => ({
          role: m.role,
          text: m.text,
        }));

        const res = await fetch(apiUrl('/api/chat'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: clean,
            history: historyPayload,
            imageBase64: attachment?.base64,
            imageMimeType: attachment?.mimeType,
            language,
            preferredProvider,
            profile: {
              bossName: profile.bossName,
              bossTitle: profile.bossTitle,
              currentOutfit: getOutfit(outfitId).name,
              memories: profile.memories.map((m) => m.fact),
            },
          }),
        });
        const data = await readJsonResponse<{
          reply?: string;
          error?: string;
          providerUsed?: string;
          modelUsed?: string;
        }>(res);
        if (!res.ok || !data?.reply) {
          throw new Error(data?.error || 'Could not reach Uma AI backend.');
        }

        const replyMsg: ChatMessage = {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          timestamp: nowLabel(),
          providerUsed: typeof data.providerUsed === 'string' ? data.providerUsed : undefined,
          modelUsed: typeof data.modelUsed === 'string' ? data.modelUsed : undefined,
        };
        setMessages((prev) => [...prev, replyMsg]);
        setAvatarMode('idle');
        if (speakReplies) speakText(data.reply);
      } catch (err) {
        if (isBackendUnavailableError(err)) {
          const greeting = getOfflineGreetingReply(clean, profile.bossName);
          if (greeting) {
            setMessages((prev) => [
              ...prev,
              {
                id: `a_off_${Date.now()}`,
                role: 'assistant',
                text: greeting,
                timestamp: nowLabel(),
              },
            ]);
            setAvatarMode('idle');
            if (speakReplies) speakText(greeting);
            return;
          }
          setMessages((prev) => [
            ...prev,
            {
              id: `err_${Date.now()}`,
              role: 'assistant',
              text: 'APK abhi kisi live AI backend server se connected nahi hai. Upar Settings icon → Backend Server URL me apna deployed HTTPS server URL save karein. Tab tak math, timers, tasks, saree looks, tax/GST, WhatsApp, call aur flashlight offline kaam karte rahenge.',
              timestamp: nowLabel(),
              error: true,
            },
          ]);
          setAvatarMode('idle');
          return;
        }
        const msg = err instanceof Error ? err.message : 'Unable to send message.';
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: 'assistant',
            text: `${msg} (Offline me math, timers, tasks, saree looks aur saved memory abhi bhi kaam karte hain.)`,
            timestamp: nowLabel(),
            error: true,
          },
        ]);
        setAvatarMode('idle');
      } finally {
        setChatLoading(false);
      }
    },
    [executeLocalCommand, language, messages, outfitId, preferredProvider, profile, speakReplies, speakText]
  );

  const toggleListening = useCallback(() => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      setInterimTranscript('');
      setAvatarMode('idle');
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      appendDeviceLog('Voice mic unavailable in this browser');
      return;
    }

    stopSpeaking();
    const recognition = new SR();
    recognition.lang = language === 'hi-IN' ? 'hi-IN' : 'en-IN';
    recognition.continuous = false;
    recognition.interimResults = true;

    let finalTranscript = '';

    recognition.onresult = (ev) => {
      let interim = '';
      for (let i = 0; i < ev.results.length; i++) {
        const item = ev.results[i];
        if (item.isFinal) {
          finalTranscript += item[0].transcript;
        } else {
          interim += item[0].transcript;
        }
      }
      setInterimTranscript(interim || finalTranscript);
    };

    recognition.onerror = (ev) => {
      const msg = formatMicError(ev?.error);
      if (msg) {
        setVoiceNote(msg);
        appendDeviceLog(`Mic: ${ev?.error || 'stopped'}`);
      }
      setIsListening(false);
      setInterimTranscript('');
      setAvatarMode('idle');
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimTranscript('');
      if (finalTranscript.trim()) {
        appendDeviceLog(`Heard: ${finalTranscript.trim()}`);
        setActiveTab('assistant');
        sendMessage(finalTranscript.trim());
      } else {
        setAvatarMode('idle');
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
      setAvatarMode('listening');
    } catch {
      setIsListening(false);
      setAvatarMode('idle');
    }
  }, [appendDeviceLog, isListening, language, sendMessage, stopSpeaking]);

  const handleLaunchPrompt = useCallback(
    (prompt: string) => {
      setActiveTab('assistant');
      sendMessage(prompt);
    },
    [sendMessage]
  );

  return (
    <div className="relative min-h-screen text-slate-100 flex flex-col">
      {/* Persistent Full-Body Floating Live Wallpaper Layer */}
      <UmaWallpaperLayer
        outfitId={outfitId}
        mode={avatarMode}
        mouthLevel={mouthLevel}
        wallpaperMode={wallpaperMode}
        onExitWallpaper={() => setWallpaperMode(false)}
        onSelectOutfit={handleSelectOutfit}
        onToggleListen={toggleListening}
        onToggleDance={handleToggleDance}
        onWave={handleWave}
        isListening={isListening}
        onOpenPersonalize={() => setPersonalizeOpen(true)}
        bossName={profile.bossName}
        activeTimer={activeTimer}
        remainingSeconds={remainingSeconds}
        interimTranscript={interimTranscript}
        wakeLockActive={wakeLockActive}
        onToggleWakeLock={handleToggleWakeLock}
      />

      {/* Workspace UI Chrome (hidden visually when Wallpaper Mode is active) */}
      <div
        className={`relative z-10 flex flex-col min-h-screen transition-opacity duration-300 ${
          wallpaperMode ? 'opacity-0 pointer-events-none select-none' : 'opacity-100'
        }`}
      >
        {/* Top Bar Contract: 3 zones separated by gap-8 */}
        <header className="sticky top-0 z-40 h-14 bg-[#0f0c18]/78 backdrop-blur-xl border-b border-white/10">
          <div className="max-w-[1380px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
            {/* Zone 1: Single-element brand wordmark */}
            <button
              type="button"
              onClick={() => setActiveTab('assistant')}
              aria-label="Uma Home"
              className="text-xl font-semibold tracking-tight text-white font-display whitespace-nowrap shrink-0 cursor-pointer"
            >
              Uma
            </button>

            {/* Zone 2: 5 concise single-line nav links (desktop) */}
            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
              {NAV_ITEMS.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer border-b-2 ${
                      active
                        ? 'text-white'
                        : 'text-purple-100/65 border-transparent hover:text-white'
                    }`}
                    style={{
                      borderBottomColor: active ? 'var(--uma-accent)' : 'transparent',
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: 1 primary action (hide Install App inside installed native APK) */}
            {nativeApp ? (
              <button
                type="button"
                onClick={() => setPersonalizeOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-semibold text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                Settings
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setInstallModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl uma-accent-btn text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Install App
              </button>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-24 md:pb-10">
          {activeTab === 'assistant' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
              <div className="lg:col-span-4 xl:col-span-4">
                <UmaAvatarStage
                  mode={avatarMode}
                  mouthLevel={mouthLevel}
                  outfitId={outfitId}
                  onSelectOutfit={handleSelectOutfit}
                  onEnterWallpaper={() => setWallpaperMode(true)}
                  onOpenPersonalize={() => setPersonalizeOpen(true)}
                  onToggleDance={handleToggleDance}
                  onWave={handleWave}
                  bossName={profile.bossName}
                  memoryCount={profile.memories.length}
                  activeTimer={activeTimer}
                  remainingSeconds={remainingSeconds}
                  onCancelTimer={() => setActiveTimer(null)}
                  language={language}
                  onLanguageChange={setLanguage}
                  voicePreset={voicePreset}
                  onVoicePresetChange={setVoicePreset}
                  onPreviewVoice={handlePreviewVoice}
                  voiceNote={voiceNote}
                  speechSupported={speechSupported}
                  isListening={isListening}
                  onToggleListen={toggleListening}
                  speakReplies={speakReplies}
                  onToggleSpeakReplies={() => {
                    setSpeakReplies((prev) => {
                      if (prev) stopSpeaking();
                      return !prev;
                    });
                  }}
                  interimTranscript={interimTranscript}
                  deviceLogs={deviceLogs}
                  onQuickDeviceCommand={(cmd) => {
                    sendMessage(cmd);
                  }}
                />
              </div>
              <div className="lg:col-span-8 xl:col-span-8">
                <AssistantChatPanel
                  bossName={profile.bossName}
                  messages={messages}
                  loading={chatLoading}
                  onSendMessage={sendMessage}
                  onClearChat={() => setMessages([])}
                  onSpeakMessage={speakText}
                />
              </div>
            </div>
          )}

          {activeTab === 'apps' && (
            <AppsBrowserHub
              initialSubTab={initialAppsSubTab}
              initialBrowseInput={initialBrowseInput}
              onClearInitial={() => {
                setInitialAppsSubTab(undefined);
                setInitialBrowseInput(undefined);
              }}
            />
          )}

          {activeTab === 'research' && (
            <ResearchView
              reports={reports}
              onSaveReport={(r) => setReports((prev) => [r, ...prev])}
              onDeleteReport={(id) => setReports((prev) => prev.filter((r) => r.id !== id))}
              initialTopic={pendingResearchTopic}
              onClearInitialTopic={() => setPendingResearchTopic('')}
            />
          )}

          {activeTab === 'skills' && (
            <SkillsView
              completedSkillIds={completedSkillIds}
              onToggleSkill={(id) =>
                setCompletedSkillIds((prev) =>
                  prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                )
              }
              onRunPrompt={handleLaunchPrompt}
            />
          )}

          {activeTab === 'architecture' && (
            <ArchitectureView onOpenInstallModal={() => setInstallModalOpen(true)} />
          )}

          {activeTab === 'tax' && (
            <TaxReportsView
              incomeOverride={taxIncomeOverride}
              onClearIncomeOverride={() => setTaxIncomeOverride(null)}
              tasks={tasks}
              onAddTask={handleAddTask}
              onToggleTask={(id) =>
                setTasks((prev) =>
                  prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
                )
              }
              onDeleteTask={(id) => setTasks((prev) => prev.filter((t) => t.id !== id))}
              onAskUmaReport={handleLaunchPrompt}
            />
          )}
        </main>

        {/* Mobile bottom thumb nav (compact h-14 = 56px; header + nav = 112px < 15% of 844px) */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-[#0f0c18]/88 backdrop-blur-xl border-t border-white/10 grid grid-cols-6"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap cursor-pointer"
                style={{
                  color: active ? 'var(--uma-accent)' : 'rgba(233, 224, 248, 0.65)',
                }}
              >
                {item.icon}
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Timer complete toast */}
      {timerToast && (
        <div className="fixed top-16 right-4 z-[70] inline-flex items-center gap-2 rounded-xl uma-glass-strong px-4 py-2.5 text-sm text-white shadow-xl border border-white/20">
          <Timer className="w-4 h-4" style={{ color: 'var(--uma-accent)' }} />
          {timerToast}
        </div>
      )}

      {/* Offline indicator */}
      {!isOnline && (
        <div className="fixed bottom-16 md:bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg">
          <WifiOff className="w-3.5 h-3.5" />
          Offline Mode — Math, timers, tasks, saree looks &amp; memory work locally.
        </div>
      )}

      {/* Looks & Self-Learning Memory Dialog */}
      <PersonalizeMemoryPanel
        open={personalizeOpen}
        onClose={() => setPersonalizeOpen(false)}
        outfitId={outfitId}
        onSelectOutfit={handleSelectOutfit}
        profile={profile}
        onUpdateProfile={(patch) => setProfile((prev) => ({ ...prev, ...patch }))}
        onAddMemory={handleAddMemory}
        onDeleteMemory={(id) =>
          setProfile((prev) => ({
            ...prev,
            memories: prev.memories.filter((m) => m.id !== id),
          }))
        }
        onClearMemories={() => setProfile((prev) => ({ ...prev, memories: [] }))}
        contacts={contacts}
        onAddContact={handleAddContact}
        onDeleteContact={handleDeleteContact}
        preferredProvider={preferredProvider}
        onPreferredProviderChange={setPreferredProvider}
        providerStatuses={providerStatuses}
        onBackendUrlChange={() => setBackendTick((n) => n + 1)}
      />

      {/* Install / Direct APK Modal */}
      <InstallApkModal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        isInstallable={pwa.isInstallable}
        isInstalled={pwa.isInstalled}
        isIOS={pwa.isIOS}
        onInstallPWA={pwa.install}
      />
    </div>
  );
}
