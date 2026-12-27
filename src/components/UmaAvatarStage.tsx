import React, { useState } from 'react';
import {
  BatteryCharging,
  Brain,
  Calculator,
  Hand,
  Maximize2,
  Mic,
  MicOff,
  Music,
  Palette,
  Play,
  Square,
  Timer,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ActiveTimer,
  AvatarMode,
  OutfitId,
  VoiceLanguage,
  VoicePreset,
} from '../types';
import { UMA_OUTFITS, getOutfit } from '../data/outfits';

interface UmaAvatarStageProps {
  mode: AvatarMode;
  mouthLevel: number;
  outfitId: OutfitId;
  onSelectOutfit: (id: OutfitId) => void;
  onEnterWallpaper: () => void;
  onOpenPersonalize: () => void;
  onToggleDance: () => void;
  onWave: () => void;
  bossName: string;
  memoryCount: number;
  activeTimer: ActiveTimer | null;
  remainingSeconds: number;
  onCancelTimer: () => void;
  language: VoiceLanguage;
  onLanguageChange: (lang: VoiceLanguage) => void;
  voicePreset: VoicePreset;
  onVoicePresetChange: (voice: VoicePreset) => void;
  onPreviewVoice: () => void;
  voiceNote: string;
  speechSupported: boolean;
  isListening: boolean;
  onToggleListen: () => void;
  speakReplies: boolean;
  onToggleSpeakReplies: () => void;
  interimTranscript: string;
  deviceLogs: string[];
  onQuickDeviceCommand: (cmd: string) => void;
}

const MODE_LABEL: Record<AvatarMode, string> = {
  idle: 'Here for you',
  listening: 'Listening closely…',
  thinking: 'Working on it…',
  speaking: 'Speaking to you',
  dancing: 'Dancing live!',
  wave: 'Waving hi!',
};

function getStageMotionClass(mode: AvatarMode): string {
  switch (mode) {
    case 'dancing':
      return 'animate-uma-dance';
    case 'wave':
      return 'animate-uma-wave';
    case 'speaking':
      return 'animate-uma-talk';
    case 'listening':
      return 'animate-uma-listen';
    case 'thinking':
      return 'animate-uma-think';
    default:
      return 'animate-uma-float';
  }
}

const STAGE_BARS = [0.42, 0.78, 1, 0.84, 0.62];

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const UmaAvatarStage: React.FC<UmaAvatarStageProps> = ({
  mode,
  mouthLevel,
  outfitId,
  onSelectOutfit,
  onEnterWallpaper,
  onOpenPersonalize,
  onToggleDance,
  onWave,
  bossName,
  memoryCount,
  activeTimer,
  remainingSeconds,
  onCancelTimer,
  language,
  onLanguageChange,
  voicePreset,
  onVoicePresetChange,
  onPreviewVoice,
  voiceNote,
  speechSupported,
  isListening,
  onToggleListen,
  speakReplies,
  onToggleSpeakReplies,
  interimTranscript,
  deviceLogs,
  onQuickDeviceCommand,
}) => {
  const [imgErrorMap, setImgErrorMap] = useState<Record<string, boolean>>({});
  const outfit = getOutfit(outfitId);
  const imgError = imgErrorMap[outfit.id];

  return (
    <section
      aria-label="Uma Live Avatar Controls"
      className="flex flex-col h-full justify-between rounded-2xl uma-glass p-5"
    >
      {/* Full-body Indian anime saree character stage */}
      <div className="flex flex-col items-center text-center">
        <div
          data-testid="avatar-waveform"
          data-mode={mode}
          className="relative w-full max-w-[270px] aspect-[3/4] rounded-2xl overflow-hidden border border-white/12 bg-gradient-to-b from-[#231938]/90 via-[#171127]/85 to-[#0e0a18]/95 flex items-end justify-center"
        >
          {/* Ambient glow tied to active saree color & voice activity */}
          <div
            className="absolute inset-0 pointer-events-none transition-opacity duration-500"
            style={{
              background: `radial-gradient(circle at 50% 42%, ${outfit.glowRgba}, transparent 68%)`,
              opacity: mode === 'speaking' || mode === 'listening' ? 1 : 0.72,
            }}
          />

          {/* Top subtle stage actions */}
          <div className="absolute top-2.5 inset-x-2.5 z-10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onOpenPersonalize}
              aria-label="Open outfits and memory"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0e0a18]/75 backdrop-blur-md border border-white/15 text-[11px] font-medium text-purple-50 hover:bg-[#1a132c] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Brain className="w-3 h-3" style={{ color: outfit.accentHex }} />
              {memoryCount} saved
            </button>
            <button
              type="button"
              onClick={onEnterWallpaper}
              aria-label="Open full-screen live wallpaper mode"
              title="Full-Screen Live Wallpaper"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0e0a18]/75 backdrop-blur-md border border-white/15 text-[11px] font-medium text-purple-50 hover:bg-[#1a132c] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Maximize2 className="w-3 h-3" style={{ color: outfit.accentHex }} />
              Wallpaper
            </button>
          </div>

          {!imgError ? (
            <img
              key={outfit.id}
              src={outfit.image}
              alt={`Uma full-body Indian anime portrait wearing ${outfit.name}`}
              referrerPolicy="no-referrer"
              onError={() => setImgErrorMap((prev) => ({ ...prev, [outfit.id]: true }))}
              className={`relative z-[1] w-full h-full object-cover object-top ${getStageMotionClass(mode)}`}
            />
          ) : (
            <div className="relative z-[1] flex flex-col items-center justify-center h-full text-purple-100/70">
              <User className="w-16 h-16" />
              <span className="mt-1 text-xs">Uma · {outfit.name}</span>
            </div>
          )}

          {/* Soft inner vignette blends portrait edges smoothly during live dance/wave tilt */}
          <div
            aria-hidden="true"
            className="absolute inset-0 z-[2] pointer-events-none"
            style={{
              boxShadow: 'inset 0 0 28px 12px rgba(14, 10, 24, 0.72)',
            }}
          />

          {/* Subtle bottom caption bar + lip-sync speech visualizer */}
          <div className="absolute bottom-0 inset-x-0 z-10 bg-gradient-to-t from-[#0d0917]/94 via-[#0d0917]/72 to-transparent px-3 pt-7 pb-2.5 text-center">
            {(mode === 'speaking' || mode === 'listening' || mode === 'dancing') && (
              <div aria-hidden="true" className="mb-1.5 flex items-end justify-center gap-1 h-4">
                {STAGE_BARS.map((w, i) => {
                  const base = mode === 'speaking' ? Math.max(0.22, mouthLevel) : mode === 'dancing' ? 0.72 : 0.38;
                  return (
                    <span
                      key={i}
                      className="w-1 rounded-full origin-bottom transition-transform duration-75"
                      style={{
                        height: '14px',
                        backgroundColor: outfit.accentHex,
                        transform: `scaleY(${Math.min(1, 0.2 + w * base)})`,
                      }}
                    />
                  );
                })}
              </div>
            )}
            <h1 className="text-lg font-semibold text-white font-display tracking-tight leading-tight">
              Uma
            </h1>
            <p className="text-[11px] text-purple-100/80 mt-0.5">
              <span>{outfit.name}</span>
              <span className="mx-1.5 opacity-60" aria-hidden="true">·</span>
              <span
                style={{
                  color:
                    mode === 'listening' || mode === 'speaking' || mode === 'dancing' || mode === 'wave'
                      ? outfit.accentHex
                      : undefined,
                }}
              >
                {MODE_LABEL[mode]}
              </span>
            </p>
          </div>
        </div>

        {/* Active countdown timer readout */}
        {activeTimer && remainingSeconds > 0 && (
          <div className="mt-3 w-full max-w-[270px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl uma-input text-xs text-purple-50">
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
              <Timer className="w-3.5 h-3.5" style={{ color: outfit.accentHex }} />
              {formatClock(remainingSeconds)} · {activeTimer.label}
            </span>
            <button
              type="button"
              onClick={onCancelTimer}
              aria-label="Cancel timer"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Instant outfit swatch picker */}
        <div className="mt-3.5 w-full max-w-[270px] flex items-center justify-between gap-2 px-2">
          <span className="text-[11px] text-purple-100/65">Outfit Look</span>
          <div className="flex items-center gap-2">
            {UMA_OUTFITS.map((o) => {
              const selected = o.id === outfitId;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onSelectOutfit(o.id)}
                  title={`${o.name} — ${o.mood}`}
                  aria-label={`Switch outfit to ${o.name}`}
                  className={`w-6 h-6 rounded-full transition-transform cursor-pointer border-2 ${
                    selected ? 'scale-110 border-white' : 'border-white/25 hover:scale-105'
                  }`}
                  style={{ backgroundColor: o.accentHex }}
                />
              );
            })}
            <button
              type="button"
              onClick={onOpenPersonalize}
              aria-label="Customize looks and memories"
              className="p-1 text-purple-100/70 hover:text-white cursor-pointer"
              title="Wardrobe & Memory"
            >
              <Palette className="w-4 h-4" />
            </button>
          </div>
        </div>

        <p className="mt-2 text-xs text-purple-100/65">
          Boss: <span className="text-white font-medium">{bossName}</span> · {outfit.fabric}
        </p>

        {interimTranscript && (
          <p className="mt-2 px-3 py-1.5 rounded-lg uma-input text-xs text-purple-100 max-w-full truncate">
            “{interimTranscript}”
          </p>
        )}

        {/* Primary voice & speech controls */}
        <div className="mt-4 flex items-center justify-center gap-2.5 w-full">
          <button
            type="button"
            onClick={onToggleListen}
            aria-label={isListening ? 'Stop voice command listening' : 'Start voice command'}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer ${
              isListening
                ? 'bg-rose-500 hover:bg-rose-400 text-white'
                : 'uma-accent-btn'
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {isListening ? 'Stop Voice' : 'Voice Command'}
          </button>

          <button
            type="button"
            onClick={onToggleSpeakReplies}
            aria-label={speakReplies ? 'Mute spoken replies' : 'Enable spoken replies'}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-medium border transition-colors whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer ${
              speakReplies
                ? 'border-white/30 bg-white/14 text-white hover:bg-white/20'
                : 'border-white/12 uma-input text-purple-100/80 hover:text-white'
            }`}
          >
            {speakReplies ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            {speakReplies ? 'Voice On' : 'Muted'}
          </button>
        </div>

        {!speechSupported && (
          <p className="mt-2 text-[11px] text-amber-200/90">
            Voice mic isn&apos;t supported in this browser — type commands directly or install on Android Chrome.
          </p>
        )}

        {/* Language & voice style selector */}
        <div className="mt-3.5 w-full space-y-2.5 text-left">
          <div>
            <label htmlFor="uma-voice-lang" className="block text-[11px] text-purple-100/65 mb-1">
              Voice &amp; Reply Language
            </label>
            <select
              id="uma-voice-lang"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as VoiceLanguage)}
              className="w-full rounded-xl uma-input px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-purple-400"
            >
              <option value="hinglish">Hinglish (Hindi + English)</option>
              <option value="hi-IN">Hindi (Devanagari / hi-IN)</option>
              <option value="en-IN">English (India / en-IN)</option>
            </select>
          </div>

          <div>
            <label htmlFor="uma-voice-preset" className="block text-[11px] text-purple-100/65 mb-1">
              Voice Style (Young Indian Female)
            </label>
            <div className="flex items-center gap-2">
              <select
                id="uma-voice-preset"
                value={voicePreset}
                onChange={(e) => onVoicePresetChange(e.target.value as VoicePreset)}
                className="flex-1 min-w-0 rounded-xl uma-input px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-purple-400"
              >
                <option value="Zephyr">Warm &amp; Cheerful (Natural)</option>
                <option value="Kore">Soft &amp; Calm</option>
              </select>
              <button
                type="button"
                onClick={onPreviewVoice}
                aria-label="Preview Uma voice"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl uma-input hover:border-white/30 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 min-h-[38px] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" style={{ color: outfit.accentHex }} />
                Test
              </button>
            </div>
            {voiceNote && (
              <p className="mt-1 text-[11px] text-purple-100/65">{voiceNote}</p>
            )}
          </div>
        </div>
      </div>

      {/* Quick actions & recent log */}
      <div className="mt-5 pt-4 border-t border-white/10 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-medium text-purple-100/70">Quick Offline Actions</h2>
          <span className="text-[11px] text-purple-100/50">Instant</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={onToggleDance}
            aria-label={mode === 'dancing' ? 'Stop dancing' : 'Make Uma dance'}
            className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[11px] transition-colors min-h-[44px] cursor-pointer ${
              mode === 'dancing'
                ? 'border-amber-300/60 bg-amber-400/18 text-amber-200'
                : 'uma-input hover:border-white/25 text-purple-100/85 hover:text-white'
            }`}
          >
            {mode === 'dancing' ? (
              <Square className="w-3.5 h-3.5 text-amber-300" />
            ) : (
              <Music className="w-3.5 h-3.5" style={{ color: outfit.accentHex }} />
            )}
            <span className="whitespace-nowrap">{mode === 'dancing' ? 'Stop' : 'Dance'}</span>
          </button>
          <button
            type="button"
            onClick={onWave}
            aria-label="Make Uma wave hi"
            className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl uma-input hover:border-white/25 text-[11px] text-purple-100/85 hover:text-white transition-colors min-h-[44px] cursor-pointer"
          >
            <Hand className="w-3.5 h-3.5" style={{ color: outfit.accentHex }} />
            <span className="whitespace-nowrap">Wave</span>
          </button>
          <button
            type="button"
            onClick={() => onQuickDeviceCommand('battery status')}
            className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl uma-input hover:border-white/25 text-[11px] text-purple-100/85 hover:text-white transition-colors min-h-[44px] cursor-pointer"
          >
            <BatteryCharging className="w-3.5 h-3.5" style={{ color: outfit.accentHex }} />
            <span className="whitespace-nowrap">Battery</span>
          </button>
          <button
            type="button"
            onClick={() => onQuickDeviceCommand('open tax report')}
            className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl uma-input hover:border-white/25 text-[11px] text-purple-100/85 hover:text-white transition-colors min-h-[44px] cursor-pointer"
          >
            <Calculator className="w-3.5 h-3.5" style={{ color: outfit.accentHex }} />
            <span className="whitespace-nowrap">Tax</span>
          </button>
        </div>

        {deviceLogs.length > 0 && (
          <div className="pt-1 space-y-1">
            {deviceLogs.slice(0, 2).map((entry, idx) => (
              <p key={idx} className="text-[11px] text-purple-100/60 truncate">
                {entry}
              </p>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
