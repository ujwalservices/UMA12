import React, { useState } from 'react';
import {
  Brain,
  Check,
  Copy,
  Cpu,
  Globe,
  Palette,
  Phone,
  Plus,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { AiProviderId, OutfitId, ProviderStatusItem, UmaContact, UmaProfile } from '../types';
import { UMA_OUTFITS } from '../data/outfits';
import {
  apiUrl,
  getBackendBaseUrl,
  normalizeBackendUrl,
  readJsonResponse,
  setBackendBaseUrl,
} from '../lib/apiBase';

const ENV_MULTI_KEY_TEMPLATE = `# Add multiple comma-separated keys in Server Secrets / .env
GEMINI_API_KEYS="key_1,key_2,key_3"
ANTHROPIC_API_KEYS="sk-ant-key_1,sk-ant-key_2"
ANTHROPIC_MODEL="claude-sonnet-5-6"
GROQ_API_KEYS="gsk_key_1,gsk_key_2"
GROQ_MODEL="llama-3.3-70b-versatile"
META_API_KEYS="meta_key_1,meta_key_2"
META_BASE_URL="https://api.meta.ai/v1"
OPENROUTER_API_KEYS="sk-or-key_1"
OPENROUTER_MODEL="meta-llama/llama-3.3-70b-instruct:free"
OPENAI_API_KEYS=""
OPENAI_BASE_URL="https://api.openai.com/v1"
MANUS_API_KEYS="manus_key_1,manus_key_2"
# Open-Source Local (No API key needed!)
OLLAMA_BASE_URL="http://localhost:11434/v1"
OLLAMA_MODEL="llama3.2"`;

interface PersonalizeMemoryPanelProps {
  open: boolean;
  onClose: () => void;
  outfitId: OutfitId;
  onSelectOutfit: (id: OutfitId) => void;
  profile: UmaProfile;
  onUpdateProfile: (next: Partial<UmaProfile>) => void;
  onAddMemory: (fact: string, source: 'boss' | 'self-learned') => void;
  onDeleteMemory: (id: string) => void;
  onClearMemories: () => void;
  contacts: UmaContact[];
  onAddContact: (contact: Omit<UmaContact, 'id'>) => void;
  onDeleteContact: (id: string) => void;
  preferredProvider: AiProviderId;
  onPreferredProviderChange: (id: AiProviderId) => void;
  providerStatuses: ProviderStatusItem[];
  onBackendUrlChange?: () => void;
}

export const PersonalizeMemoryPanel: React.FC<PersonalizeMemoryPanelProps> = ({
  open,
  onClose,
  outfitId,
  onSelectOutfit,
  profile,
  onUpdateProfile,
  onAddMemory,
  onDeleteMemory,
  onClearMemories,
  contacts,
  onAddContact,
  onDeleteContact,
  preferredProvider,
  onPreferredProviderChange,
  providerStatuses,
  onBackendUrlChange,
}) => {
  const [newFact, setNewFact] = useState('');
  const [bossNameDraft, setBossNameDraft] = useState(profile.bossName);
  const [bossTitleDraft, setBossTitleDraft] = useState(profile.bossTitle);
  const [savedNotice, setSavedNotice] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactRelation, setContactRelation] = useState('Brother');
  const [contactPhone, setContactPhone] = useState('');
  const [contactError, setContactError] = useState('');
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [backendUrlDraft, setBackendUrlDraft] = useState(() => getBackendBaseUrl());
  const [savedBackendUrl, setSavedBackendUrl] = useState(() => getBackendBaseUrl());
  const [backendMsg, setBackendMsg] = useState('');
  const [backendStatus, setBackendStatus] = useState<'idle' | 'ok' | 'warn' | 'err'>('idle');
  const [backendTesting, setBackendTesting] = useState(false);

  React.useEffect(() => {
    const current = getBackendBaseUrl();
    setBossNameDraft(profile.bossName);
    setBossTitleDraft(profile.bossTitle);
    setBackendUrlDraft(current);
    setSavedBackendUrl(current);
    setBackendMsg('');
    setBackendStatus('idle');
  }, [profile.bossName, profile.bossTitle, open]);

  if (!open) return null;

  const handleSaveIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    const name = bossNameDraft.trim() || 'Ujwal';
    const title = bossTitleDraft.trim() || 'Boss';
    onUpdateProfile({ bossName: name, bossTitle: title });
    setSavedNotice('Identity saved.');
    window.setTimeout(() => setSavedNotice(''), 1600);
  };

  const handleAddFact = (e: React.FormEvent) => {
    e.preventDefault();
    if (newFact.trim().length < 3) return;
    onAddMemory(newFact.trim(), 'boss');
    setNewFact('');
  };

  const handleAddContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = contactPhone.replace(/[^\d+]/g, '');
    if (cleanPhone.replace(/\D/g, '').length < 7) {
      setContactError('Enter a valid phone number (at least 7 digits).');
      return;
    }
    const cleanName = contactName.trim() || contactRelation;
    onAddContact({
      name: cleanName,
      relation: contactRelation,
      phone: cleanPhone,
    });
    setContactName('');
    setContactPhone('');
    setContactError('');
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="personalize-panel-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl uma-glass-strong p-5 sm:p-6 text-slate-100 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="personalize-panel-title" className="text-xl font-semibold text-white font-display">
              Uma&apos;s Looks &amp; Self-Learning Memory
            </h2>
            <p className="mt-1 text-sm text-purple-100/70">
              Switch Uma&apos;s saree outfits, let her auto-personalize her look, and manage everything she remembers about you.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close personalization settings"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Saree Outfit Wardrobe */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white font-display inline-flex items-center gap-2">
              <Palette className="w-4 h-4" style={{ color: 'var(--uma-accent)' }} />
              Outfit Wardrobe (Full-Body Live Look)
            </h3>
            <label className="inline-flex items-center gap-2 text-xs text-purple-100/80 cursor-pointer">
              <input
                type="checkbox"
                checked={profile.autoPersonalize}
                onChange={(e) => onUpdateProfile({ autoPersonalize: e.target.checked })}
                className="rounded accent-purple-400"
              />
              Auto-switch by task/time
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {UMA_OUTFITS.map((outfit) => {
              const selected = outfit.id === outfitId;
              return (
                <button
                  key={outfit.id}
                  type="button"
                  onClick={() => onSelectOutfit(outfit.id)}
                  className={`group rounded-xl overflow-hidden text-left border transition-all cursor-pointer ${
                    selected
                      ? 'border-white/60 bg-white/12'
                      : 'border-white/10 bg-black/25 hover:border-white/30'
                  }`}
                >
                  <div className="relative aspect-[4/5] bg-[#140f24] overflow-hidden">
                    <img
                      src={outfit.image}
                      alt={outfit.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                    />
                    {selected && (
                      <span
                        className="absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center text-[#0e0a18]"
                        style={{ backgroundColor: outfit.accentHex }}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <div className="p-2.5">
                    <p className="text-xs font-semibold text-white truncate">{outfit.name}</p>
                    <p className="text-[11px] text-purple-100/65 truncate">{outfit.mood}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Boss Identity */}
        <section className="pt-5 border-t border-white/10 space-y-3">
          <h3 className="text-sm font-semibold text-white font-display inline-flex items-center gap-2">
            <UserCheck className="w-4 h-4" style={{ color: 'var(--uma-accent)' }} />
            Boss Identity
          </h3>
          <form onSubmit={handleSaveIdentity} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="uma-boss-name" className="block text-xs text-purple-100/70 mb-1">
                Your Name
              </label>
              <input
                id="uma-boss-name"
                type="text"
                value={bossNameDraft}
                onChange={(e) => setBossNameDraft(e.target.value)}
                className="w-full rounded-lg uma-input px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-purple-400"
              />
            </div>
            <div>
              <label htmlFor="uma-boss-title" className="block text-xs text-purple-100/70 mb-1">
                Role / Title
              </label>
              <input
                id="uma-boss-title"
                type="text"
                value={bossTitleDraft}
                onChange={(e) => setBossTitleDraft(e.target.value)}
                className="w-full rounded-lg uma-input px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-purple-400"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full py-2 px-4 rounded-lg uma-accent-btn text-sm font-medium min-h-[40px] cursor-pointer"
              >
                {savedNotice || 'Save Boss'}
              </button>
            </div>
          </form>
        </section>

        {/* Self-Learning Memory Bank */}
        <section className="pt-5 border-t border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white font-display inline-flex items-center gap-2">
              <Brain className="w-4 h-4" style={{ color: 'var(--uma-accent)' }} />
              Memory Bank ({profile.memories.length})
            </h3>
            {profile.memories.length > 0 && (
              <button
                type="button"
                onClick={onClearMemories}
                className="text-xs text-rose-300 hover:text-rose-200 cursor-pointer"
              >
                Clear All
              </button>
            )}
          </div>

          <p className="text-xs text-purple-100/65">
            Say &ldquo;Yaad rakhna...&rdquo; or &ldquo;Mujhe ... pasand hai&rdquo; in chat, and Uma automatically saves it locally and uses it in every conversation.
          </p>

          <form onSubmit={handleAddFact} className="flex gap-2">
            <label htmlFor="uma-memory-input" className="sr-only">
              Teach Uma a new fact
            </label>
            <input
              id="uma-memory-input"
              type="text"
              value={newFact}
              onChange={(e) => setNewFact(e.target.value)}
              placeholder="e.g., Mujhe short bullet answers aur Python FastAPI pasand hai..."
              className="flex-1 rounded-lg uma-input px-3 py-2 text-sm text-white placeholder:text-purple-200/40 focus:outline-none focus:ring-2 focus:ring-purple-400"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg uma-accent-btn text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Teach
            </button>
          </form>

          {profile.memories.length === 0 ? (
            <p className="py-5 text-center text-xs text-purple-100/60">
              No saved memories yet. Teach Uma your preferences above or in chat.
            </p>
          ) : (
            <ul className="divide-y divide-white/10 max-h-48 overflow-y-auto">
              {profile.memories.map((item) => (
                <li key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-slate-100">{item.fact}</p>
                    <p className="text-[11px] text-purple-100/55 mt-0.5 tabular-nums inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      {item.source === 'self-learned' ? 'Self-learned' : 'Added by boss'} · {item.createdAt}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(item.id)}
                    aria-label={`Remove memory ${item.fact}`}
                    className="p-1 text-slate-400 hover:text-rose-300 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Saved Contacts for Offline Voice Call / WhatsApp */}
        <section className="pt-5 border-t border-white/10 space-y-3">
          <h3 className="text-sm font-semibold text-white font-display inline-flex items-center gap-2">
            <Phone className="w-4 h-4" style={{ color: 'var(--uma-accent)' }} />
            Quick Contacts ({contacts.length})
          </h3>
          <p className="text-xs text-purple-100/65">
            Save numbers locally (works offline) so voice commands like &ldquo;make a call to my brother&rdquo; or &ldquo;WhatsApp brother hi&rdquo; open straight to the right person.
          </p>
          <form onSubmit={handleAddContactSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Name (e.g. Rohan)"
              aria-label="Contact name"
              className="sm:col-span-4 rounded-lg uma-input px-3 py-2 text-sm text-white placeholder:text-purple-200/40 focus:outline-none focus:ring-2 focus:ring-purple-400"
            />
            <select
              value={contactRelation}
              onChange={(e) => setContactRelation(e.target.value)}
              aria-label="Contact relation"
              className="sm:col-span-3 rounded-lg uma-input px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-purple-400"
            >
              <option value="Brother">Brother</option>
              <option value="Sister">Sister</option>
              <option value="Mom">Mom</option>
              <option value="Dad">Dad</option>
              <option value="Friend">Friend</option>
              <option value="Work">Work</option>
            </select>
            <input
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="Phone (+91...)"
              aria-label="Contact phone number"
              className="sm:col-span-3 rounded-lg uma-input px-3 py-2 text-sm text-white placeholder:text-purple-200/40 focus:outline-none focus:ring-2 focus:ring-purple-400"
            />
            <button
              type="submit"
              className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg uma-accent-btn text-sm font-medium min-h-[40px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add
            </button>
          </form>
          {contactError && <p className="text-xs text-rose-300">{contactError}</p>}

          {contacts.length > 0 ? (
            <ul className="divide-y divide-white/10 max-h-40 overflow-y-auto">
              {contacts.map((c) => (
                <li key={c.id} className="py-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-slate-100 truncate">
                      {c.name} <span className="text-xs text-purple-200/60">· {c.relation}</span>
                    </p>
                    <p className="text-xs font-mono text-purple-100/70 tabular-nums">{c.phone}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteContact(c.id)}
                    aria-label={`Remove contact ${c.name}`}
                    className="p-1 text-slate-400 hover:text-rose-300 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-2 text-xs text-purple-100/55">
              No saved contacts yet — add Brother, Mom, Dad, etc. above.
            </p>
          )}
        </section>

        {/* Multi-Provider Failover & Open-Source Engine Selector (Server-Side Keys Only) */}
        <section className="pt-5 border-t border-white/10 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white font-display inline-flex items-center gap-2">
              <Cpu className="w-4 h-4" style={{ color: 'var(--uma-accent)' }} />
              AI Engine &amp; Multi-Key Failover
            </h3>
            <select
              aria-label="Preferred AI Engine"
              value={preferredProvider}
              onChange={(e) => onPreferredProviderChange(e.target.value as AiProviderId)}
              className="rounded-lg uma-input px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-purple-400"
            >
              <option value="auto">Auto Failover (Recommended)</option>
              <option value="gemini">Google Gemini</option>
              <option value="claude">Anthropic Claude</option>
              <option value="groq">Groq (Open-Source Llama)</option>
              <option value="meta">Meta Model / Llama API</option>
              <option value="openrouter">OpenRouter (Free / Multi-Model)</option>
              <option value="openai">OpenAI / Compatible API</option>
              <option value="manus">Manus AI Agent</option>
              <option value="ollama">Ollama (Local Open-Source)</option>
            </select>
          </div>

          {/* APK Backend Server URL (no API keys stored on phone) */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const trimmed = backendUrlDraft.trim();
              if (!trimmed) {
                setBackendBaseUrl('');
                setSavedBackendUrl('');
                onBackendUrlChange?.();
                setBackendStatus('idle');
                setBackendMsg('Cleared — using default same-origin server.');
                return;
              }
              const normalized = normalizeBackendUrl(trimmed);
              if (!normalized) {
                setBackendStatus('err');
                setBackendMsg('Valid HTTPS URL daalo, jaise: https://your-uma-server.run.app');
                return;
              }
              const persisted = setBackendBaseUrl(normalized);
              setBackendUrlDraft(persisted);
              setSavedBackendUrl(persisted);
              onBackendUrlChange?.();

              if (/^https:\/\/ais-(dev|pre)-/i.test(persisted)) {
                setBackendStatus('warn');
                setBackendMsg(
                  'Saved! Lekin ye AI Studio ka private preview URL hai (login cookie lagta hai), isliye APK se connect nahi hoga. App Publish karke apna public HTTPS URL (ya Render/Railway/Cloud Run URL) daalo.'
                );
                return;
              }

              setBackendTesting(true);
              setBackendStatus('idle');
              setBackendMsg('Saved! Testing /api/health...');
              const controller = new AbortController();
              const timer = window.setTimeout(() => controller.abort(), 7000);
              try {
                const r = await fetch(apiUrl('/api/health'), { signal: controller.signal });
                const data = await readJsonResponse<{ ok?: boolean; providersConfigured?: number }>(r);
                if (r.ok && data?.ok) {
                  setBackendStatus('ok');
                  setBackendMsg(
                    `Connected! ${data.providersConfigured ?? 0} AI provider(s) ready on server.`
                  );
                } else {
                  setBackendStatus('warn');
                  setBackendMsg(`Saved, lekin server ne status ${r.status} diya.`);
                }
              } catch (err) {
                setBackendStatus('warn');
                const msg = err instanceof Error ? err.message : '';
                if (normalized.startsWith('http://')) {
                  setBackendMsg(
                    'Saved, lekin Android APK me remote http:// block hota hai — https:// server URL use karein.'
                  );
                } else if (/connected nahi hai|valid response/i.test(msg)) {
                  setBackendMsg(
                    'Saved, lekin is URL ne JSON backend ki jagah HTML page bheja. Public Uma backend server URL check karein.'
                  );
                } else {
                  setBackendMsg(
                    'Saved, lekin is phone se /api/health reach nahi hua (URL, internet ya CORS check karein).'
                  );
                }
              } finally {
                window.clearTimeout(timer);
                setBackendTesting(false);
                onBackendUrlChange?.();
              }
            }}
            className="rounded-xl bg-black/25 border border-white/10 p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="uma-backend-url"
                className="flex items-center gap-1.5 text-xs font-medium text-white"
              >
                <Globe className="w-3.5 h-3.5" style={{ color: 'var(--uma-accent)' }} />
                Backend Server URL (for installed Android APK)
              </label>
              {savedBackendUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setBackendBaseUrl('');
                    setBackendUrlDraft('');
                    setSavedBackendUrl('');
                    setBackendStatus('idle');
                    setBackendMsg('Saved URL cleared.');
                    onBackendUrlChange?.();
                  }}
                  className="text-[11px] text-rose-300 hover:text-rose-200 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="uma-backend-url"
                type="text"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={backendUrlDraft}
                onChange={(e) => setBackendUrlDraft(e.target.value)}
                placeholder="https://your-uma-server.run.app"
                className="flex-1 rounded-lg uma-input px-3 py-2 text-xs text-white placeholder:text-purple-200/40 focus:outline-none focus:ring-2 focus:ring-purple-400"
              />
              <button
                type="submit"
                disabled={backendTesting}
                className="px-3.5 py-2 rounded-lg uma-accent-btn text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {backendTesting ? 'Testing...' : 'Save & Test'}
              </button>
            </div>
            {savedBackendUrl && (
              <p className="text-[11px] font-mono text-emerald-300/90 break-all">
                Saved: {savedBackendUrl}
              </p>
            )}
            {backendMsg && (
              <p
                className={`text-[11px] ${
                  backendStatus === 'ok'
                    ? 'text-emerald-300'
                    : backendStatus === 'err'
                      ? 'text-rose-300'
                      : backendStatus === 'warn'
                        ? 'text-amber-300'
                        : 'text-purple-100/80'
                }`}
              >
                {backendMsg}
              </p>
            )}
            <p className="text-[11px] text-purple-100/55">
              Sirf apna public HTTPS server URL daalo (AI Studio ka <span className="font-mono">ais-dev / ais-pre</span> preview URL login ke peeche hota hai). API keys kabhi APK me mat daalna.
            </p>
          </form>

          <p className="text-xs text-purple-100/65">
            Limit reached errors avoid karne ke liye server Secrets / <span className="font-mono text-white">.env</span> me multiple comma-separated keys ya keyless open-source <strong>Ollama</strong> add karo. Security ke liye keys browser UI me nahi, sirf server side par rakhi jaati hain.
          </p>

          {providerStatuses.length > 0 && (
            <div className="divide-y divide-white/8 rounded-xl bg-black/25 border border-white/10 px-3">
              {providerStatuses.map((p) => (
                <div key={p.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="text-slate-100 font-medium truncate">
                      {p.label}{' '}
                      <span className="text-purple-200/55 font-normal">
                        · {p.kind === 'open-source' ? 'Open-Source' : 'Cloud'}
                      </span>
                    </p>
                    <p className="text-[11px] font-mono text-purple-100/55 truncate">{p.envVarHint}</p>
                  </div>
                  <span
                    className={`whitespace-nowrap shrink-0 font-medium ${
                      p.configured ? 'text-emerald-300' : 'text-purple-200/45'
                    }`}
                  >
                    {p.configured
                      ? p.id === 'ollama'
                        ? 'Ready (Local)'
                        : `Ready (${p.keyCount} key${p.keyCount > 1 ? 's' : ''})`
                      : 'Not set'}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-xl bg-[#090D14] border border-white/10 overflow-hidden">
            <div className="flex items-center justify-between px-3 py-2 border-b border-white/8">
              <span className="text-[11px] font-mono text-purple-100/75">.env.example (multi-key template)</span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(ENV_MULTI_KEY_TEMPLATE);
                    setCopiedEnv(true);
                    window.setTimeout(() => setCopiedEnv(false), 1800);
                  } catch {
                    // ignore
                  }
                }}
                className="inline-flex items-center gap-1 text-xs text-slate-200 hover:text-white cursor-pointer"
              >
                {copiedEnv ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedEnv ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="p-3 overflow-x-auto text-[11px] font-mono text-slate-300 leading-relaxed">
              <code>{ENV_MULTI_KEY_TEMPLATE}</code>
            </pre>
          </div>
        </section>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-white/10 hover:bg-white/16 text-sm font-medium text-white cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
