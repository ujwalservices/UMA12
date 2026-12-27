import type { AiProviderId, ConcreteProviderId } from './utils/providerRouter';

export type { AiProviderId, ConcreteProviderId };

export interface ProviderStatusItem {
  id: ConcreteProviderId;
  label: string;
  kind: 'cloud' | 'open-source';
  envVarHint: string;
  defaultModel: string;
  configured: boolean;
  keyCount: number;
  supportsVision: boolean;
}

export type AvatarMode = 'idle' | 'listening' | 'thinking' | 'speaking' | 'dancing' | 'wave';
export type VoiceLanguage = 'hi-IN' | 'en-IN' | 'hinglish';
export type VoicePreset = 'Zephyr' | 'Kore';
export type OutfitId = 'royal' | 'festive' | 'pastel' | 'emerald';

export interface UmaContact {
  id: string;
  name: string;
  relation: string;
  phone: string;
}

export interface QuickActionLink {
  label: string;
  href: string;
  kind: 'whatsapp' | 'call' | 'sms' | 'email' | 'app';
}

export interface UmaMemoryItem {
  id: string;
  fact: string;
  source: 'boss' | 'self-learned';
  createdAt: string;
}

export interface UmaProfile {
  bossName: string;
  bossTitle: string;
  autoPersonalize: boolean;
  preferredOutfit: OutfitId;
  memories: UmaMemoryItem[];
}

export interface ActiveTimer {
  id: string;
  label: string;
  endsAt: number;
  totalSeconds: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  imagePreview?: string;
  commandExecuted?: string;
  providerUsed?: string;
  modelUsed?: string;
  actions?: QuickActionLink[];
  error?: boolean;
}

export interface ResearchCitation {
  title: string;
  url: string;
}

export interface ResearchTraceStep {
  kind: string;
  detail: string;
}

export interface SavedResearchReport {
  id: string;
  topic: string;
  depth: 'quick' | 'report' | 'technical';
  report: string;
  citations: ResearchCitation[];
  trace: ResearchTraceStep[];
  modelUsed: string;
  createdAt: string;
}

export interface WorkTask {
  id: string;
  title: string;
  category: 'Work' | 'Tax' | 'Code' | 'Report';
  completed: boolean;
  createdAt: string;
}
