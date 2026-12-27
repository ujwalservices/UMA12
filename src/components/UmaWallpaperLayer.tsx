import React, { useEffect, useRef, useState } from 'react';
import {
  Hand,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Music,
  Palette,
  Sparkles,
  Square,
  Sun,
  Timer,
  User,
} from 'lucide-react';
import type { ActiveTimer, AvatarMode, OutfitId } from '../types';
import { UMA_OUTFITS, getOutfit } from '../data/outfits';

interface UmaWallpaperLayerProps {
  outfitId: OutfitId;
  mode: AvatarMode;
  mouthLevel: number;
  wallpaperMode: boolean;
  onExitWallpaper: () => void;
  onSelectOutfit: (id: OutfitId) => void;
  onToggleListen: () => void;
  onToggleDance: () => void;
  onWave: () => void;
  isListening: boolean;
  onOpenPersonalize: () => void;
  bossName: string;
  activeTimer: ActiveTimer | null;
  remainingSeconds: number;
  interimTranscript: string;
  wakeLockActive: boolean;
  onToggleWakeLock: () => void;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getMotionClass(mode: AvatarMode): string {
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

const MODE_CAPTION: Record<AvatarMode, string> = {
  idle: 'Floating live',
  listening: 'Listening closely…',
  thinking: 'Thinking…',
  speaking: 'Talking to you',
  dancing: 'Dancing live!',
  wave: 'Waving hi!',
};

const LIP_BARS = [0.45, 0.72, 1, 0.85, 0.96, 0.68, 0.42];

export const UmaWallpaperLayer: React.FC<UmaWallpaperLayerProps> = ({
  outfitId,
  mode,
  mouthLevel,
  wallpaperMode,
  onExitWallpaper,
  onSelectOutfit,
  onToggleListen,
  onToggleDance,
  onWave,
  isListening,
  onOpenPersonalize,
  bossName,
  activeTimer,
  remainingSeconds,
  interimTranscript,
  wakeLockActive,
  onToggleWakeLock,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgErrorMap, setImgErrorMap] = useState<Record<string, boolean>>({});
  const activeOutfit = getOutfit(outfitId);
  const isDancing = mode === 'dancing';
  const isSpeaking = mode === 'speaking';

  // Ambient silk-dust particles (plus energetic sparkles when Uma dances or talks)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let rafId = 0;
    const count = isDancing ? 44 : 28;
    const particles = Array.from({ length: count }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 41) % 100) / 100,
      r: 0.9 + (i % 4) * (isDancing ? 0.85 : 0.55),
      vy: (0.00018 + (i % 5) * 0.00006) * (isDancing ? 2.4 : 1),
      vx: ((i % 2 === 0 ? 1 : -1) * (0.00006 + (i % 3) * 0.00003)) * (isDancing ? 2.2 : 1),
      alpha: 0.16 + (i % 4) * 0.09,
      phase: i * 0.7,
    }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let tick = 0;
    const draw = () => {
      tick += 0.05;
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      for (const p of particles) {
        p.y -= p.vy * (isSpeaking ? 1.85 : 1);
        p.x += p.vx + (isDancing ? Math.sin(tick + p.phase) * 0.0005 : 0);
        if (p.y < -0.02) p.y = 1.02;
        if (p.x < -0.02) p.x = 1.02;
        if (p.x > 1.02) p.x = -0.02;

        const pulse = isDancing ? 0.7 + 0.5 * Math.abs(Math.sin(tick * 1.4 + p.phase)) : 1;
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, p.r * pulse, 0, Math.PI * 2);
        ctx.fillStyle = isDancing && p.phase % 2 > 1 ? '#fde68a' : activeOutfit.accentHex;
        ctx.globalAlpha = Math.min(
          0.95,
          isSpeaking || mode === 'listening' || isDancing ? p.alpha * 1.65 : p.alpha
        );
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(draw);
    };

    draw();
    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [activeOutfit.accentHex, isDancing, isSpeaking, mode]);

  const hasError = imgErrorMap[activeOutfit.id];
  const auraScale = isSpeaking ? 1 + mouthLevel * 0.22 : isDancing ? 1.12 : 1;

  return (
    <>
      {/* Fixed full-screen live wallpaper layer */}
      <div
        aria-hidden={!wallpaperMode}
        className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none"
      >
        {/* Dynamic twilight ambient glow behind Uma */}
        <div
          className="absolute inset-0 transition-opacity duration-700"
          style={{
            background: `radial-gradient(50rem 50rem at ${wallpaperMode ? '50%' : '26%'} 48%, ${activeOutfit.glowRgba}, transparent 68%)`,
            opacity: isSpeaking || mode === 'listening' || isDancing ? 1 : 0.78,
          }}
        />

        {/* Ambient silk-dust & dance sparkle canvas */}
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

        {/* Full-body live floating character with real-time body language */}
        <div
          className={`absolute inset-0 flex transition-all duration-700 ${
            wallpaperMode
              ? 'items-start justify-center pt-5 sm:pt-6 opacity-100'
              : 'items-end justify-center lg:justify-start lg:pl-[4vw] opacity-28 lg:opacity-38'
          }`}
        >
          <div
            className={`relative flex items-end justify-center ${getMotionClass(mode)} ${
              wallpaperMode
                ? 'h-[69vh] sm:h-[74vh] max-h-[750px]'
                : 'h-[88vh] sm:h-[94vh] max-h-[960px]'
            }`}
          >
            {/* Audio-reactive ambient aura behind Uma */}
            <div
              className="absolute bottom-[10%] w-[280px] sm:w-[360px] h-[280px] sm:h-[360px] rounded-full blur-3xl transition-transform duration-150"
              style={{
                backgroundColor: activeOutfit.accentHex,
                transform: `scale(${auraScale})`,
                opacity: isSpeaking
                  ? 0.25 + mouthLevel * 0.25
                  : isDancing
                  ? 0.34
                  : mode === 'listening'
                  ? 0.26
                  : wallpaperMode
                  ? 0.18
                  : 0.08,
              }}
            />

            {!hasError ? (
              <img
                key={activeOutfit.id}
                src={activeOutfit.image}
                alt={`Uma wearing ${activeOutfit.name}`}
                referrerPolicy="no-referrer"
                onError={() => setImgErrorMap((prev) => ({ ...prev, [activeOutfit.id]: true }))}
                className="relative h-full w-auto max-w-[92vw] object-contain object-bottom transition-opacity duration-500"
                style={{
                  maskImage: wallpaperMode
                    ? 'radial-gradient(ellipse 56% 84% at 50% 49%, black 38%, transparent 82%)'
                    : 'radial-gradient(ellipse 58% 84% at 50% 47%, black 40%, transparent 86%)',
                  WebkitMaskImage: wallpaperMode
                    ? 'radial-gradient(ellipse 56% 84% at 50% 49%, black 38%, transparent 82%)'
                    : 'radial-gradient(ellipse 58% 84% at 50% 47%, black 40%, transparent 86%)',
                }}
              />
            ) : (
              <div className="flex flex-col items-center justify-center h-[60vh] w-[280px] rounded-3xl uma-glass text-slate-300">
                <User className="w-20 h-20 opacity-60" />
                <span className="mt-2 font-display text-lg">Uma · {activeOutfit.name}</span>
              </div>
            )}

            {/* Speech-reactive lip-sync waveform arc in Wallpaper Mode */}
            {wallpaperMode && (isSpeaking || isDancing || mode === 'listening') && (
              <div
                aria-hidden="true"
                className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-end gap-1 h-7 px-3.5 py-1.5 rounded-full bg-[#0e0a18]/72 backdrop-blur-md border border-white/15"
              >
                {LIP_BARS.map((weight, i) => {
                  const base = isSpeaking ? Math.max(0.18, mouthLevel) : isDancing ? 0.65 : 0.35;
                  const scaleY = Math.min(1, 0.22 + weight * base);
                  return (
                    <span
                      key={i}
                      className="w-1 rounded-full origin-bottom transition-transform duration-75"
                      style={{
                        height: '16px',
                        backgroundColor: activeOutfit.accentHex,
                        transform: `scaleY(${scaleY})`,
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Contrast scrim in Workspace Mode so foreground text remains crisp WCAG AA */}
        {!wallpaperMode && (
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(15,12,24,0.52) 0%, rgba(15,12,24,0.72) 48%, rgba(15,12,24,0.82) 100%)',
            }}
          />
        )}
      </div>

      {/* Interactive minimal overlay dock ONLY when Wallpaper Mode is active */}
      {wallpaperMode && (
        <div
          data-testid="wallpaper-overlay"
          data-mode={mode}
          className="fixed inset-0 z-50 flex flex-col justify-between p-4 sm:p-6 pointer-events-none"
        >
          {/* Top floating caption */}
          <div className="flex items-start justify-between gap-3">
            <div className="uma-glass-strong rounded-2xl px-4 py-2.5 pointer-events-auto max-w-[70vw]">
              <p className="font-display text-base font-semibold text-white tracking-tight">
                Uma <span className="mx-1 text-purple-200/50 font-normal">·</span> {activeOutfit.name}
              </p>
              <p className="text-xs text-purple-100/75 mt-0.5">
                Hi {bossName} · {MODE_CAPTION[mode]}
              </p>
              {interimTranscript && (
                <p className="text-xs mt-1 text-white/90 truncate">“{interimTranscript}”</p>
              )}
            </div>

            <div className="flex items-center gap-2 pointer-events-auto">
              {activeTimer && remainingSeconds > 0 && (
                <div className="uma-glass-strong rounded-xl px-3 py-2 text-xs font-mono text-white tabular-nums inline-flex items-center gap-1.5">
                  <Timer className="w-3.5 h-3.5" style={{ color: activeOutfit.accentHex }} />
                  {formatClock(remainingSeconds)}
                </div>
              )}
              <button
                type="button"
                onClick={onToggleWakeLock}
                aria-label={wakeLockActive ? 'Release keep screen on' : 'Keep screen awake while floating'}
                title={wakeLockActive ? 'Screen Awake On' : 'Keep Screen Awake'}
                className={`uma-glass-strong inline-flex items-center justify-center p-2.5 rounded-xl transition-colors min-h-[44px] min-w-[44px] cursor-pointer ${
                  wakeLockActive ? 'text-amber-300 border-amber-300/40' : 'text-purple-100/80 hover:text-white'
                }`}
              >
                <Sun className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onExitWallpaper}
                aria-label="Exit live wallpaper mode"
                className="uma-glass-strong inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium text-white hover:bg-white/15 transition-colors whitespace-nowrap min-h-[44px] cursor-pointer"
              >
                <Minimize2 className="w-4 h-4" />
                Workspace
              </button>
            </div>
          </div>

          {/* Bottom floating dock */}
          <div className="flex flex-col items-center gap-2.5 pointer-events-auto">
            {/* Compact outfit quick-switch row */}
            <div className="uma-glass-strong rounded-2xl p-1.5 flex items-center gap-1.5">
              {UMA_OUTFITS.map((o) => {
                const active = o.id === outfitId;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => onSelectOutfit(o.id)}
                    aria-label={`Wear ${o.name}`}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active ? 'bg-white/16 text-white' : 'text-purple-100/70 hover:text-white'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border border-white/30"
                      style={{ backgroundColor: o.accentHex }}
                    />
                    <span className="hidden sm:inline">{o.name.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>

            <div className="uma-glass-strong rounded-2xl p-2 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={onToggleListen}
                aria-label={isListening ? 'Stop voice listening' : 'Talk to Uma'}
                className={`inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-sm font-medium transition-all min-h-[44px] cursor-pointer whitespace-nowrap ${
                  isListening ? 'bg-rose-500 text-white' : 'uma-accent-btn'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {isListening ? 'Listening…' : 'Talk'}
              </button>
              <button
                type="button"
                onClick={onToggleDance}
                aria-label={isDancing ? 'Stop dancing' : 'Make Uma dance'}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-sm min-h-[44px] cursor-pointer whitespace-nowrap transition-colors ${
                  isDancing ? 'bg-amber-400 text-[#0e0a18] font-semibold' : 'bg-white/8 hover:bg-white/14 text-white'
                }`}
              >
                {isDancing ? <Square className="w-3.5 h-3.5" /> : <Music className="w-4 h-4" />}
                <span className="hidden sm:inline">{isDancing ? 'Stop' : 'Dance'}</span>
              </button>
              <button
                type="button"
                onClick={onWave}
                aria-label="Make Uma wave"
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/8 hover:bg-white/14 text-sm text-white min-h-[44px] cursor-pointer whitespace-nowrap"
              >
                <Hand className="w-4 h-4" />
                <span className="hidden sm:inline">Wave</span>
              </button>
              <button
                type="button"
                onClick={onOpenPersonalize}
                aria-label="Open outfits, contacts and memory settings"
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/8 hover:bg-white/14 text-sm text-white min-h-[44px] cursor-pointer whitespace-nowrap"
              >
                <Palette className="w-4 h-4" />
                <span className="hidden sm:inline">Looks</span>
              </button>
              <button
                type="button"
                onClick={onExitWallpaper}
                aria-label="Back to full dashboard"
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/8 hover:bg-white/14 text-sm text-white min-h-[44px] cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span className="hidden sm:inline">Chat</span>
              </button>
            </div>
            <p className="text-[11px] text-purple-100/65 text-center px-3">
              In-app Live Wallpaper Mode · For floating over other Android apps, build the native APK via Install App.
            </p>
          </div>
        </div>
      )}
    </>
  );
};

export { Maximize2 };
