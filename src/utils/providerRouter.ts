export type AiProviderId =
  | 'auto'
  | 'gemini'
  | 'claude'
  | 'groq'
  | 'meta'
  | 'openrouter'
  | 'openai'
  | 'manus'
  | 'ollama';
export type ConcreteProviderId = Exclude<AiProviderId, 'auto'>;

export interface ProviderMeta {
  id: ConcreteProviderId;
  label: string;
  kind: 'cloud' | 'open-source';
  envVarHint: string;
  defaultModel: string;
}

export const PROVIDER_CATALOG: ProviderMeta[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    kind: 'cloud',
    envVarHint: 'GEMINI_API_KEYS (or GEMINI_API_KEY)',
    defaultModel: 'gemini-helium',
  },
  {
    id: 'claude',
    label: 'Anthropic Claude',
    kind: 'cloud',
    envVarHint: 'ANTHROPIC_API_KEYS (or CLAUDE_API_KEYS)',
    defaultModel: 'claude-sonnet-5-6',
  },
  {
    id: 'groq',
    label: 'Groq (Open-Source Llama)',
    kind: 'open-source',
    envVarHint: 'GROQ_API_KEYS',
    defaultModel: 'llama-3.3-70b-versatile',
  },
  {
    id: 'meta',
    label: 'Meta Model / Llama API',
    kind: 'open-source',
    envVarHint: 'META_API_KEYS (+ optional META_BASE_URL)',
    defaultModel: 'meta-llama/Llama-3.3-70B-Instruct',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (Free / Multi-Model)',
    kind: 'open-source',
    envVarHint: 'OPENROUTER_API_KEYS',
    defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
  },
  {
    id: 'openai',
    label: 'OpenAI / Compatible API',
    kind: 'cloud',
    envVarHint: 'OPENAI_API_KEYS (+ OPENAI_BASE_URL)',
    defaultModel: 'gpt-4o-mini',
  },
  {
    id: 'manus',
    label: 'Manus AI Agent',
    kind: 'cloud',
    envVarHint: 'MANUS_API_KEYS (async task.create)',
    defaultModel: 'manus-v2',
  },
  {
    id: 'ollama',
    label: 'Ollama / Local Open-Source',
    kind: 'open-source',
    envVarHint: 'OLLAMA_BASE_URL (no key needed)',
    defaultModel: 'llama3.2',
  },
];

const PLACEHOLDER_RE = /^(MY_|YOUR_|REPLACE_|sk-xxx|example)/i;

/**
 * Splits comma/newline-separated env keys into a deduplicated clean list,
 * ignoring empty entries and placeholder strings.
 */
export function parseKeyList(...rawValues: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of rawValues) {
    if (!raw) continue;
    const parts = raw.split(/[\n,;]+/);
    for (const part of parts) {
      const clean = part.trim().replace(/^["']|["']$/g, '');
      if (!clean || clean.length < 8 || PLACEHOLDER_RE.test(clean)) continue;
      if (!seen.has(clean)) {
        seen.add(clean);
        result.push(clean);
      }
    }
  }
  return result;
}

/**
 * Checks whether an HTTP status or upstream message indicates a quota/rate-limit error.
 */
export function isQuotaOrRateLimitError(status?: number, message?: string): boolean {
  if (status === 429) return true;
  if (!message) return false;
  return /RESOURCE_EXHAUSTED|rate[\s_-]?limit|quota|too many requests|exceeded/i.test(message);
}

/**
 * Computes cooldown duration: longer when daily quota is hit, shorter for per-minute bursts.
 */
export function getCooldownMs(message?: string): number {
  if (message && /per[\s_-]?day|daily/i.test(message)) {
    return 10 * 60 * 1000;
  }
  return 60 * 1000;
}

/**
 * Selects the next non-cooled-down key index using round-robin starting at `cursor`.
 * Returns -1 when every key is currently cooling down.
 */
export function pickNextAvailableKeyIndex(
  keys: string[],
  cooldownMap: Map<string, number>,
  providerId: string,
  cursor: number,
  now: number
): number {
  if (keys.length === 0) return -1;
  for (let offset = 0; offset < keys.length; offset++) {
    const idx = (cursor + offset) % keys.length;
    const slotId = `${providerId}:${idx}`;
    const until = cooldownMap.get(slotId) ?? 0;
    if (now >= until) {
      return idx;
    }
  }
  return -1;
}

/**
 * Validates that a configured server-side base URL uses http(s) and strips trailing slashes.
 */
export function normalizeBaseUrl(raw?: string): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return trimmed;
  } catch {
    return null;
  }
}

/**
 * Builds the ordered list of concrete providers to attempt for a request.
 * In `auto` mode, follows `envOrder` (default: gemini -> claude -> groq -> meta -> openrouter -> openai -> manus -> ollama).
 * When a specific provider is preferred, tries it first and still fails over to others if exhausted.
 */
export function buildProviderOrder(
  preferred: AiProviderId,
  configuredIds: ConcreteProviderId[],
  envOrderRaw?: string
): ConcreteProviderId[] {
  const configuredSet = new Set<ConcreteProviderId>(configuredIds);
  const defaultOrder: ConcreteProviderId[] = [
    'gemini',
    'claude',
    'groq',
    'meta',
    'openrouter',
    'openai',
    'manus',
    'ollama',
  ];

  const customOrder = (envOrderRaw || '')
    .split(/[\s,;]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is ConcreteProviderId =>
      defaultOrder.includes(s as ConcreteProviderId)
    );

  const baseOrder: ConcreteProviderId[] = [];
  for (const id of [...customOrder, ...defaultOrder]) {
    if (!baseOrder.includes(id) && configuredSet.has(id)) {
      baseOrder.push(id);
    }
  }

  if (preferred !== 'auto' && configuredSet.has(preferred)) {
    return [preferred, ...baseOrder.filter((id) => id !== preferred)];
  }
  return baseOrder;
}
