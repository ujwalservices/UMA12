import React, { useState } from 'react';
import { Check, Copy, Download, Layers, Smartphone } from 'lucide-react';
import {
  ARCHITECTURE_LAYERS,
  BUBBLEWRAP_COMMANDS,
  CAPACITOR_COMMANDS,
} from '../data/knowledge';

const ARCH_COVER_SRC = '/src/assets/images/uma_architecture_cover_1798304262402.jpg';
const DEVICE_BRIDGE_SRC = '/src/assets/images/uma_device_bridge_1798304264133.jpg';

interface ArchitectureViewProps {
  onOpenInstallModal: () => void;
}

export const ArchitectureView: React.FC<ArchitectureViewProps> = ({ onOpenInstallModal }) => {
  const [selectedLayerId, setSelectedLayerId] = useState(ARCHITECTURE_LAYERS[0].id);
  const [copiedId, setCopiedId] = useState<'bubblewrap' | 'capacitor' | null>(null);
  const [archImgError, setArchImgError] = useState(false);
  const [devImgError, setDevImgError] = useState(false);

  const selectedLayer =
    ARCHITECTURE_LAYERS.find((l) => l.id === selectedLayerId) || ARCHITECTURE_LAYERS[0];

  const handleCopy = async (id: 'bubblewrap' | 'capacitor', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="space-y-8">
      {/* Header + cover */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 flex flex-col justify-center">
          <h1 className="text-2xl sm:text-3xl font-semibold text-white font-display tracking-tight">
            Uma System Architecture &amp; APK Blueprint
          </h1>
          <p className="mt-2.5 text-sm text-slate-300 leading-relaxed">
            Senior AI Architect blueprint detailing every technology layer required to operate voice commands, live avatar, coding, tax/reporting tools, grounded research, offline Edge AI, and Android APK packaging.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenInstallModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl uma-accent-btn text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Install PWA / APK Guide
            </button>
            <span className="text-xs text-slate-400">
              6 modular layers · Offline-ready
            </span>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl overflow-hidden uma-glass min-h-[220px]">
          {!archImgError ? (
            <img
              src={ARCH_COVER_SRC}
              alt="Isometric hardware and software architecture of Uma AI system"
              referrerPolicy="no-referrer"
              onError={() => setArchImgError(true)}
              className="w-full h-full object-cover lg:max-h-[300px]"
            />
          ) : (
            <div className="w-full h-full min-h-[220px] flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 text-slate-400">
              <Layers className="w-10 h-10 mb-2" />
              <span className="text-xs">Uma Modular Architecture</span>
            </div>
          )}
        </div>
      </div>

      {/* Interactive 6-Layer Stack Inspector */}
      <section aria-labelledby="layer-inspector-heading" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 space-y-2 flex flex-col">
          <h2 id="layer-inspector-heading" className="text-sm font-semibold text-slate-300 mb-1">
            Select an Architecture Layer
          </h2>
          {ARCHITECTURE_LAYERS.map((layer) => {
            const active = layer.id === selectedLayer.id;
            return (
              <button
                key={layer.id}
                type="button"
                onClick={() => setSelectedLayerId(layer.id)}
                className={`w-full text-left px-4 py-3.5 rounded-2xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-white/14 border-white/35 text-white'
                    : 'uma-glass text-purple-100/80 hover:border-white/25 hover:text-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium font-display">
                    {layer.index}. {layer.title}
                  </span>
                  <span className="text-xs text-slate-400 font-mono whitespace-nowrap">
                    {layer.latencyProfile}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400 line-clamp-1">{layer.role}</p>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-7 rounded-2xl uma-glass p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-mono text-blue-400">
              Layer {selectedLayer.index} · {selectedLayer.latencyProfile}
            </p>
            <h3 className="mt-1 text-xl font-semibold text-white font-display">
              {selectedLayer.title}
            </h3>
            <p className="mt-2.5 text-sm text-slate-300 leading-relaxed">{selectedLayer.details}</p>

            <div className="mt-6 pt-5 border-t border-white/8">
              <h4 className="text-xs font-medium text-slate-400 mb-2">Core Technologies</h4>
              <p className="text-sm text-slate-200 font-mono leading-relaxed">
                {selectedLayer.technologies.join(' · ')}
              </p>
            </div>

            <div className="mt-6 pt-5 border-t border-white/8">
              <h4 className="text-xs font-medium text-slate-400 mb-1.5 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-blue-400" />
                Android Device &amp; APK Upgrade Path
              </h4>
              <p className="text-sm text-slate-300 leading-relaxed">{selectedLayer.androidNote}</p>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-white/8">
            <h4 className="text-xs font-medium text-slate-400 mb-2">End-to-End Voice Execution Pipeline</h4>
            <p className="text-xs font-mono text-slate-300 leading-relaxed">
              Voice / Mic → Intent Parser → Local Action or Express API → gemini-helium → Spoken Reply &amp; UI Update
            </p>
          </div>
        </div>
      </section>

      {/* Device Bridge & Direct APK Packaging */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch pt-4 border-t border-white/8">
        <div className="lg:col-span-5 rounded-2xl overflow-hidden uma-glass min-h-[240px]">
          {!devImgError ? (
            <img
              src={DEVICE_BRIDGE_SRC}
              alt="Android smartphone, laptop, and smart speaker voice device bridge"
              referrerPolicy="no-referrer"
              onError={() => setDevImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 text-slate-400">
              <Smartphone className="w-10 h-10 mb-2" />
              <span className="text-xs">Multi-Device Voice Bridge</span>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div>
            <h2 className="text-xl font-semibold text-white font-display">
              Direct Android APK Build Commands
            </h2>
            <p className="mt-1 text-sm text-purple-100/75">
              This platform hosts web/PWA apps and cannot output a signed binary <span className="font-mono text-white">.apk</span> directly inside the browser. Use either command set below to compile a real installable APK — and note that floating over <em>other</em> Android apps (<span className="font-mono text-white">SYSTEM_ALERT_WINDOW</span>) or setting Uma as the OS home-screen live wallpaper (<span className="font-mono text-white">WallpaperService</span>) requires Option B (Capacitor + native Kotlin service).
            </p>
          </div>

          <div className="rounded-2xl uma-glass overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/8">
              <span className="text-xs font-medium text-slate-200">
                Option A · Bubblewrap TWA (Fastest Signed APK)
              </span>
              <button
                type="button"
                onClick={() => handleCopy('bubblewrap', BUBBLEWRAP_COMMANDS)}
                className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                {copiedId === 'bubblewrap' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedId === 'bubblewrap' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="p-3.5 overflow-x-auto text-xs font-mono text-slate-300 leading-relaxed bg-[#090D14]">
              <code>{BUBBLEWRAP_COMMANDS}</code>
            </pre>
          </div>

          <div className="rounded-2xl uma-glass overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/8">
              <span className="text-xs font-medium text-slate-200">
                Option B · Capacitor + Android Studio (Native OS Controls)
              </span>
              <button
                type="button"
                onClick={() => handleCopy('capacitor', CAPACITOR_COMMANDS)}
                className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                {copiedId === 'capacitor' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedId === 'capacitor' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="p-3.5 overflow-x-auto text-xs font-mono text-slate-300 leading-relaxed bg-[#090D14]">
              <code>{CAPACITOR_COMMANDS}</code>
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
};
