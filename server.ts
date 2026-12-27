import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  PROVIDER_CATALOG,
  buildProviderOrder,
  getCooldownMs,
  isQuotaOrRateLimitError,
  normalizeBaseUrl,
  parseKeyList,
  pickNextAvailableKeyIndex,
  type AiProviderId,
  type ConcreteProviderId,
} from './src/utils/providerRouter.ts';
import {
  MS_SESSION_COOKIE_NAME,
  MS_STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteMsSessionToken,
  getMsSessionToken,
  getRedirectUri,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveMsSessionToken,
} from './server/msOauthHelpers.ts';
import {
  extractReadablePage,
  isPrivateOrBlockedIp,
  validateSafePublicUrl,
} from './src/utils/webSafety.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Cached GoogleGenAI clients keyed by individual API key (never exposed to client)
const geminiClientCache = new Map<string, GoogleGenAI>();
const geminiAudioClientCache = new Map<string, GoogleGenAI>();
const keyCooldownUntil = new Map<string, number>();
const providerCursor = new Map<string, number>();

function getProviderKeys(id: ConcreteProviderId): string[] {
  switch (id) {
    case 'gemini':
      return parseKeyList(process.env.GEMINI_API_KEYS, process.env.GEMINI_API_KEY);
    case 'claude':
      return parseKeyList(
        process.env.ANTHROPIC_API_KEYS,
        process.env.ANTHROPIC_API_KEY,
        process.env.CLAUDE_API_KEYS,
        process.env.CLAUDE_API_KEY
      );
    case 'groq':
      return parseKeyList(process.env.GROQ_API_KEYS, process.env.GROQ_API_KEY);
    case 'meta':
      return parseKeyList(
        process.env.META_API_KEYS,
        process.env.META_API_KEY,
        process.env.MODEL_API_KEY
      );
    case 'openrouter':
      return parseKeyList(process.env.OPENROUTER_API_KEYS, process.env.OPENROUTER_API_KEY);
    case 'openai':
      return parseKeyList(process.env.OPENAI_API_KEYS, process.env.OPENAI_API_KEY);
    case 'manus':
      return parseKeyList(process.env.MANUS_API_KEYS, process.env.MANUS_API_KEY);
    case 'ollama':
      return [];
  }
}

function getProviderModel(id: ConcreteProviderId): string {
  switch (id) {
    case 'gemini':
      return 'gemini-helium';
    case 'claude':
      return process.env.ANTHROPIC_MODEL?.trim() || 'claude-sonnet-5-6';
    case 'groq':
      return process.env.GROQ_MODEL?.trim() || 'llama-3.3-70b-versatile';
    case 'meta':
      return process.env.META_MODEL?.trim() || 'meta-llama/Llama-3.3-70B-Instruct';
    case 'openrouter':
      return process.env.OPENROUTER_MODEL?.trim() || 'meta-llama/llama-3.3-70b-instruct:free';
    case 'openai':
      return process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';
    case 'manus':
      return 'manus-v2';
    case 'ollama':
      return process.env.OLLAMA_MODEL?.trim() || 'llama3.2';
  }
}

function getProviderBaseUrl(id: ConcreteProviderId): string | null {
  switch (id) {
    case 'claude':
      return normalizeBaseUrl(process.env.ANTHROPIC_BASE_URL) || 'https://api.anthropic.com';
    case 'groq':
      return 'https://api.groq.com/openai/v1';
    case 'meta':
      return normalizeBaseUrl(process.env.META_BASE_URL) || 'https://api.meta.ai/v1';
    case 'openrouter':
      return 'https://openrouter.ai/api/v1';
    case 'openai':
      return normalizeBaseUrl(process.env.OPENAI_BASE_URL) || 'https://api.openai.com/v1';
    case 'manus':
      return 'https://api.manus.ai';
    case 'ollama':
      return normalizeBaseUrl(process.env.OLLAMA_BASE_URL);
    default:
      return null;
  }
}

function getConfiguredProviders(): ConcreteProviderId[] {
  const active: ConcreteProviderId[] = [];
  if (getProviderKeys('gemini').length > 0) active.push('gemini');
  if (getProviderKeys('claude').length > 0) active.push('claude');
  if (getProviderKeys('groq').length > 0) active.push('groq');
  if (getProviderKeys('meta').length > 0) active.push('meta');
  if (getProviderKeys('openrouter').length > 0) active.push('openrouter');
  if (getProviderKeys('openai').length > 0) active.push('openai');
  if (getProviderKeys('manus').length > 0) active.push('manus');
  if (getProviderBaseUrl('ollama')) active.push('ollama');
  return active;
}

function getGeminiClient(apiKey: string, audio = false): GoogleGenAI {
  const cache = audio ? geminiAudioClientCache : geminiClientCache;
  let client = cache.get(apiKey);
  if (!client) {
    client = new GoogleGenAI({
      apiKey,
      ...(audio ? { apiVersion: 'v1beta' as const } : {}),
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cache.set(apiKey, client);
  }
  return client;
}

async function callOpenAiCompatibleChat(opts: {
  baseUrl: string;
  apiKey?: string;
  model: string;
  systemPrompt: string;
  history: Array<{ role: string; text: string }>;
  prompt: string;
  imageBase64?: string;
  imageMimeType?: string;
  extraHeaders?: Record<string, string>;
}): Promise<string> {
  const messages: Array<Record<string, unknown>> = [
    { role: 'system', content: opts.systemPrompt },
  ];
  for (const turn of opts.history.slice(-8)) {
    if (!turn || typeof turn.text !== 'string' || !turn.text.trim()) continue;
    messages.push({
      role: turn.role === 'assistant' ? 'assistant' : 'user',
      content: turn.text.slice(0, 3000),
    });
  }
  if (opts.imageBase64 && opts.imageMimeType) {
    messages.push({
      role: 'user',
      content: [
        { type: 'text', text: opts.prompt || 'Analyze this image accurately.' },
        {
          type: 'image_url',
          image_url: { url: `data:${opts.imageMimeType};base64,${opts.imageBase64}` },
        },
      ],
    });
  } else {
    messages.push({ role: 'user', content: opts.prompt });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 25000);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(opts.extraHeaders || {}),
    };
    if (opts.apiKey) headers.Authorization = `Bearer ${opts.apiKey}`;

    const res = await fetch(`${opts.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: opts.model,
        messages,
        temperature: 0.7,
      }),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string } | string;
    };
    if (!res.ok) {
      const errMsg =
        typeof data?.error === 'string'
          ? data.error
          : data?.error?.message || `Upstream HTTP ${res.status}`;
      const err = new Error(errMsg) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    const content = data?.choices?.[0]?.message?.content;
    return typeof content === 'string' ? content.trim() : '';
  } finally {
    clearTimeout(timeoutId);
  }
}

async function callAnthropicChat(opts: {
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: Array<{ role: string; text: string }>;
  prompt: string;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<string> {
  const messages: Array<{ role: 'user' | 'assistant'; content: unknown }> = [];
  for (const turn of opts.history.slice(-8)) {
    if (!turn || typeof turn.text !== 'string' || !turn.text.trim()) continue;
    const role: 'user' | 'assistant' = turn.role === 'assistant' ? 'assistant' : 'user';
    const text = turn.text.slice(0, 3000);
    // Anthropic requires strictly alternating user/assistant turns
    if (messages.length > 0 && messages[messages.length - 1].role === role) {
      const prev = messages[messages.length - 1].content;
      messages[messages.length - 1].content = `${typeof prev === 'string' ? prev : ''}\n${text}`;
    } else if (messages.length === 0 && role === 'assistant') {
      continue;
    } else {
      messages.push({ role, content: text });
    }
  }

  const userContent: Array<Record<string, unknown>> = [];
  if (opts.imageBase64 && opts.imageMimeType) {
    userContent.push({
      type: 'image',
      source: {
        type: 'base64',
        media_type: opts.imageMimeType,
        data: opts.imageBase64,
      },
    });
  }
  userContent.push({
    type: 'text',
    text: opts.prompt || 'Analyze this image accurately.',
  });

  if (messages.length > 0 && messages[messages.length - 1].role === 'user') {
    const prevText =
      typeof messages[messages.length - 1].content === 'string'
        ? (messages[messages.length - 1].content as string)
        : '';
    messages[messages.length - 1].content = [
      ...(prevText ? [{ type: 'text', text: prevText }] : []),
      ...userContent,
    ];
  } else {
    messages.push({ role: 'user', content: userContent });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch(`${opts.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': opts.apiKey,
        'anthropic-version': process.env.ANTHROPIC_VERSION?.trim() || '2026-10-21',
      },
      body: JSON.stringify({
        model: opts.model,
        max_tokens: 2048,
        system: opts.systemPrompt,
        messages,
      }),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as {
      content?: Array<{ type?: string; text?: string }>;
      error?: { message?: string } | string;
    };
    if (!res.ok) {
      const errMsg =
        typeof data?.error === 'string'
          ? data.error
          : data?.error?.message || `Anthropic HTTP ${res.status}`;
      const err = new Error(errMsg) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    const text = (data.content || [])
      .filter((block) => block?.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('\n')
      .trim();
    return text;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function callManusTask(opts: {
  baseUrl: string;
  apiKey: string;
  prompt: string;
}): Promise<string> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch(`${opts.baseUrl}/v2/task.create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-manus-api-key': opts.apiKey,
      },
      body: JSON.stringify({
        message: {
          content: opts.prompt,
        },
      }),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      task_id?: string;
      task_title?: string;
      task_url?: string;
      share_url?: string;
      error?: { code?: string; message?: string };
    };
    if (!res.ok || data.ok === false) {
      const errMsg = data?.error?.message || `Manus HTTP ${res.status}`;
      const err = new Error(errMsg) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    const safeUrl =
      typeof data.task_url === 'string' && /^https:\/\//i.test(data.task_url)
        ? data.task_url
        : undefined;
    const title = typeof data.task_title === 'string' && data.task_title.trim()
      ? data.task_title.trim()
      : 'Manus Task';
    const taskId = typeof data.task_id === 'string' ? data.task_id.trim() : '';

    const lines = [
      `**Manus AI Task Created**`,
      `- **Title:** ${title}`,
      ...(taskId ? [`- **Task ID:** \`${taskId}\``] : []),
      ...(safeUrl ? [`- **Live Link:** [Open task in Manus](${safeUrl})`] : []),
      '',
      'Manus ek async agent task API hai — task cloud par run ho raha hai. Upar diye link se live progress aur final output dekh sakte ho.',
    ];
    return lines.join('\n');
  } finally {
    clearTimeout(timeoutId);
  }
}

const UMA_SYSTEM_INSTRUCTION = `You are Uma, a sharp, warm, senior AI architect and personal assistant.
You fluently understand and respond in the user's preferred language (Hinglish, Hindi, or English).
Your core strengths cover:
- Coding & engineering (Python, SQL, TypeScript, FastAPI, React, Docker, Cloud Run, Android APK via Bubblewrap/Capacitor, Kotlin AccessibilityService)
- Structured reporting & business documents (executive summaries, tables, KPI breakdowns, action plans)
- Indian tax & GST explanations (Income Tax New vs Old Regime, Section 87A, 80C/80D/HRA, CGST/SGST/IGST) with a brief reminder to verify final filings with a CA
- All 9 AI Categories: Generative AI, Machine Learning, Deep Learning, NLP, Computer Vision, Agentic AI, Speech & Audio AI, Robotics, and Edge AI
- All 3 AI Skill Tracks: Non-Tech (Prompt engineering, AI tools, content creation, no-code Zapier/Make, fact-checking), Tech (Python/SQL, Data analysis, PyTorch/TensorFlow, RAG/LangChain, Cloud deployment), and Business (AI strategy, use-case planning, data privacy & ethics)

Be practical, direct, and well-structured using clean markdown headings, bullet lists, tables, and fenced code blocks with language tags. When analyzing uploaded images (Computer Vision), describe what you actually see accurately. Always stay safe, ethical, and honest about platform limitations (for example, web apps cannot directly toggle Android OS settings without a native APK wrapper with user permissions).`;

interface StepLike {
  type?: string;
  content?: Array<{ type?: string; text?: string; annotations?: Array<Record<string, unknown>> }>;
  summary?: Array<{ type?: string; text?: string }>;
  result?: unknown;
  queries?: string[];
}

function extractFullOutputText(interaction: { output_text?: string; steps?: unknown[] }): string {
  const steps = (interaction.steps ?? []) as StepLike[];
  let combined = '';
  for (const step of steps) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const part of step.content) {
        if (part.type === 'text' && typeof part.text === 'string') {
          combined += part.text;
        }
      }
    }
  }
  return combined.trim() || interaction.output_text?.trim() || '';
}

interface CitationItem {
  title: string;
  url: string;
}

function extractCitationsAndTrace(interaction: { steps?: unknown[] }): {
  citations: CitationItem[];
  trace: Array<{ kind: string; detail: string }>;
} {
  const steps = (interaction.steps ?? []) as StepLike[];
  const seen = new Set<string>();
  const citations: CitationItem[] = [];
  const trace: Array<{ kind: string; detail: string }> = [];

  const pushCitation = (url?: string, title?: string) => {
    if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url)) return;
    if (seen.has(url)) return;
    seen.add(url);
    let fallbackTitle = url;
    try {
      fallbackTitle = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      // keep raw URL
    }
    citations.push({ url, title: (title && title.trim()) || fallbackTitle });
  };

  for (const step of steps) {
    if (step.type === 'thought') {
      const thoughtText = step.summary
        ?.filter((c) => c.type === 'text' && c.text)
        .map((c) => c.text)
        .join(' ')
        .trim();
      if (thoughtText) {
        trace.push({ kind: 'Reasoning', detail: thoughtText.slice(0, 220) });
      }
    } else if (step.type === 'google_search_call') {
      const q = Array.isArray(step.queries) ? step.queries.join(', ') : 'Live web query';
      trace.push({ kind: 'Web Search', detail: q });
    } else if (step.type === 'google_search_result') {
      if (Array.isArray(step.result)) {
        for (const item of step.result as Array<Record<string, unknown>>) {
          pushCitation(
            typeof item.url === 'string' ? item.url : typeof item.uri === 'string' ? item.uri : undefined,
            typeof item.title === 'string' ? item.title : undefined
          );
        }
        trace.push({ kind: 'Sources Collected', detail: `Reviewed ${step.result.length} web result(s)` });
      }
    } else if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const part of step.content) {
        if (Array.isArray(part.annotations)) {
          for (const ann of part.annotations) {
            if (ann.type === 'url_citation' || typeof ann.url === 'string') {
              pushCitation(
                typeof ann.url === 'string' ? ann.url : undefined,
                typeof ann.title === 'string' ? ann.title : undefined
              );
            }
          }
        }
      }
    }
  }

  return { citations, trace };
}

function formatApiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; message?: string; code?: string };
  const status = typeof e?.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : 500;
  const raw = e?.message || 'Upstream AI request failed.';
  if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(raw) || status === 401 || status === 403) {
    return {
      status,
      message: 'API key is missing or invalid. Please check your key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|quota/i.test(raw) || status === 429) {
    return {
      status: 429,
      message: 'Rate limit or quota reached on the current API key. Wait a moment and retry, or upgrade your key in Settings > Secrets.',
    };
  }
  return { status, message: raw };
}

function ensureApiKey(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable live AI responses.',
    });
    return false;
  }
  return true;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '12mb' }));
  app.use(cookieParser());

  // Allow requests from Capacitor Android/iOS WebView shells to reach a deployed Uma server
  const CAPACITOR_ALLOWED_ORIGINS = new Set([
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
    'ionic://localhost',
  ]);
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && CAPACITOR_ALLOWED_ORIGINS.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      if (req.method === 'OPTIONS') {
        res.sendStatus(204);
        return;
      }
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    const configured = getConfiguredProviders();
    res.json({
      ok: true,
      hasApiKey: getProviderKeys('gemini').length > 0,
      providersConfigured: configured.length,
      model: 'gemini-helium',
      deepResearchMode: 'grounded_search_free_tier',
    });
  });

  // Safe provider metadata (NEVER exposes API keys or secret fragments)
  app.get('/api/providers', (_req, res) => {
    const providers = PROVIDER_CATALOG.map((meta) => {
      const keys = getProviderKeys(meta.id);
      const isOllama = meta.id === 'ollama';
      const configured = isOllama ? Boolean(getProviderBaseUrl('ollama')) : keys.length > 0;
      return {
        id: meta.id,
        label: meta.label,
        kind: meta.kind,
        envVarHint: meta.envVarHint,
        defaultModel: getProviderModel(meta.id),
        configured,
        keyCount: isOllama ? (configured ? 1 : 0) : keys.length,
        supportsVision:
          meta.id === 'gemini' ||
          meta.id === 'claude' ||
          meta.id === 'openai' ||
          meta.id === 'openrouter',
      };
    });
    res.json({
      providers,
      order: buildProviderOrder('auto', getConfiguredProviders(), process.env.PROVIDER_ORDER),
    });
  });

  // Multimodal Chat / Voice / Coding / Vision Endpoint (multi-key + open-source failover)
  app.post('/api/chat', async (req, res) => {
    const { message, history, imageBase64, imageMimeType, language, profile, preferredProvider } = req.body ?? {};
    const prompt = typeof message === 'string' ? message.trim() : '';

    if (!prompt && !imageBase64) {
      res.status(400).json({ error: 'Message or image attachment is required.' });
      return;
    }

    try {
      const langHint =
        language === 'hi-IN'
          ? 'Respond primarily in natural Hindi (Devanagari script or easy Hinglish for code terms).'
          : language === 'en-IN'
          ? 'Respond in crisp, warm, natural Indian English.'
          : 'Respond in natural Hinglish (easy Hindi + English mix), matching the user’s style.';

      const bossName =
        typeof profile?.bossName === 'string' && profile.bossName.trim()
          ? profile.bossName.trim().slice(0, 60)
          : 'Ujwal';
      const bossTitle =
        typeof profile?.bossTitle === 'string' && profile.bossTitle.trim()
          ? profile.bossTitle.trim().slice(0, 60)
          : 'Boss';
      const currentOutfit =
        typeof profile?.currentOutfit === 'string' && profile.currentOutfit.trim()
          ? profile.currentOutfit.trim().slice(0, 40)
          : 'Black Frock';
      const memoryList = Array.isArray(profile?.memories)
        ? profile.memories
            .filter((m: unknown) => typeof m === 'string' && m.trim().length > 0)
            .slice(0, 15)
            .map((m: string) => `- ${m.trim().slice(0, 160)}`)
            .join('\n')
        : '';

      const personaBlock = `Personalization & Relationship Context:
- Your boss's name is **${bossName}** (${bossTitle}). Always remember him, greet him naturally, and address him warmly as ${bossName} (or occasionally "boss" playfully).
- Your persona: A bright, graceful, caring young Indian woman (early 20s) wearing modest traditional sarees (currently wearing: ${currentOutfit}).
- Communication style: Communicate warmly like a supportive, caring girlfriend — affectionate, cheerful, playful, genuinely attentive, and respectful (keep everything tasteful and wholesome). Be strongly **action-oriented**: don't just explain passively, propose or complete concrete steps, give ready-to-use code/checklists/tables, and confirm tasks crisply.
- If ${bossName} shares a new preference or fact about himself, acknowledge that you'll remember it.
- Be honest about web platform limits: in-app Live Wallpaper Mode floats full-body inside Uma, while floating over other Android apps (SYSTEM_ALERT_WINDOW) or OS home-screen WallpaperService requires building the native Android APK via Capacitor/Kotlin.
${memoryList ? `\nSaved facts you remember about ${bossName}:\n${memoryList}` : ''}`;

      const allowedMimes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
      const hasImage =
        typeof imageBase64 === 'string' &&
        imageBase64.length > 0 &&
        typeof imageMimeType === 'string';
      if (hasImage && !allowedMimes.includes(imageMimeType)) {
        res.status(400).json({ error: 'Unsupported image type. Use PNG, JPEG, WebP, or GIF.' });
        return;
      }

      const safeHistory = Array.isArray(history) ? history.slice(-8) : [];
      const fullSystemPrompt = `${UMA_SYSTEM_INSTRUCTION}\n\n${personaBlock}\n\nLanguage preference: ${langHint}`;
      const configured = getConfiguredProviders();
      if (configured.length === 0) {
        res.status(503).json({
          error:
            'No AI provider is configured on the server. Add GEMINI_API_KEYS, ANTHROPIC_API_KEYS, GROQ_API_KEYS, META_API_KEYS, OPENROUTER_API_KEYS, OPENAI_API_KEYS, MANUS_API_KEYS, or OLLAMA_BASE_URL in server environment variables.',
        });
        return;
      }

      const validProviders: AiProviderId[] = [
        'auto',
        'gemini',
        'claude',
        'groq',
        'meta',
        'openrouter',
        'openai',
        'manus',
        'ollama',
      ];
      const pref: AiProviderId = validProviders.includes(preferredProvider) ? preferredProvider : 'auto';
      const order = buildProviderOrder(pref, configured, process.env.PROVIDER_ORDER);

      let lastErr: unknown = null;
      let attempts = 0;

      for (const providerId of order) {
        const model = getProviderModel(providerId);
        // Skip vision-incapable providers when user attached an image if another provider is available
        if (
          hasImage &&
          (providerId === 'groq' || providerId === 'meta' || providerId === 'manus' || providerId === 'ollama') &&
          order.length > 1
        ) {
          continue;
        }

        if (providerId === 'gemini') {
          const keys = getProviderKeys('gemini');
          const startCursor = providerCursor.get('gemini') ?? 0;
          for (let tries = 0; tries < keys.length; tries++) {
            const now = Date.now();
            const idx = pickNextAvailableKeyIndex(keys, keyCooldownUntil, 'gemini', (startCursor + tries) % keys.length, now);
            if (idx === -1) break;
            const key = keys[idx];
            attempts++;
            try {
              const client = getGeminiClient(key, false);
              const inputSteps: Array<Record<string, unknown>> = [];
              for (const turn of safeHistory) {
                if (!turn || typeof turn.text !== 'string' || !turn.text.trim()) continue;
                inputSteps.push({
                  type: turn.role === 'assistant' ? 'model_output' : 'user_input',
                  content: [{ type: 'text', text: turn.text.slice(0, 3000) }],
                });
              }
              const currentContent: Array<Record<string, unknown>> = [];
              if (hasImage) {
                currentContent.push({ type: 'image', mime_type: imageMimeType, data: imageBase64 });
              }
              currentContent.push({
                type: 'text',
                text: prompt || 'Analyze this image in detail and explain key findings or actionable steps.',
              });
              const interactionInput =
                inputSteps.length > 0
                  ? [...inputSteps, { type: 'user_input', content: currentContent }]
                  : currentContent;

              const interaction = await client.interactions.create({
                model,
                input: interactionInput as never,
                system_instruction: fullSystemPrompt,
                generation_config: { thinking_level: 'low' },
                store: false,
              });
              providerCursor.set('gemini', (idx + 1) % keys.length);
              const text = extractFullOutputText(interaction as unknown as { output_text?: string; steps?: unknown[] });
              res.json({
                reply: text || 'No response text was returned by the model.',
                providerUsed: 'gemini',
                modelUsed: model,
                failoverUsed: attempts > 1,
              });
              return;
            } catch (err) {
              lastErr = err;
              const e = err as { status?: number; message?: string };
              if (isQuotaOrRateLimitError(e?.status, String(e?.message || ''))) {
                keyCooldownUntil.set(`gemini:${idx}`, Date.now() + getCooldownMs(String(e?.message || '')));
                continue;
              }
              break;
            }
          }
          continue;
        }

        // Anthropic Claude (Messages API with multi-key rotation)
        if (providerId === 'claude') {
          const baseUrl = getProviderBaseUrl('claude');
          const keys = getProviderKeys('claude');
          if (!baseUrl || keys.length === 0) continue;
          const startCursor = providerCursor.get('claude') ?? 0;
          for (let tries = 0; tries < keys.length; tries++) {
            const idx = pickNextAvailableKeyIndex(keys, keyCooldownUntil, 'claude', (startCursor + tries) % keys.length, Date.now());
            if (idx === -1) break;
            attempts++;
            try {
              const text = await callAnthropicChat({
                baseUrl,
                apiKey: keys[idx],
                model,
                systemPrompt: fullSystemPrompt,
                history: safeHistory,
                prompt: prompt || 'Analyze this image accurately.',
                imageBase64: hasImage ? imageBase64 : undefined,
                imageMimeType: hasImage ? imageMimeType : undefined,
              });
              providerCursor.set('claude', (idx + 1) % keys.length);
              res.json({
                reply: text || 'Claude returned an empty response.',
                providerUsed: 'claude',
                modelUsed: model,
                failoverUsed: attempts > 1,
              });
              return;
            } catch (err) {
              lastErr = err;
              const e = err as { status?: number; message?: string };
              if (isQuotaOrRateLimitError(e?.status, String(e?.message || ''))) {
                keyCooldownUntil.set(`claude:${idx}`, Date.now() + getCooldownMs(String(e?.message || '')));
                continue;
              }
              break;
            }
          }
          continue;
        }

        // Manus AI Agent (v2 async task.create with multi-key rotation)
        if (providerId === 'manus') {
          const baseUrl = getProviderBaseUrl('manus');
          const keys = getProviderKeys('manus');
          if (!baseUrl || keys.length === 0) continue;
          const startCursor = providerCursor.get('manus') ?? 0;
          for (let tries = 0; tries < keys.length; tries++) {
            const idx = pickNextAvailableKeyIndex(keys, keyCooldownUntil, 'manus', (startCursor + tries) % keys.length, Date.now());
            if (idx === -1) break;
            attempts++;
            try {
              const text = await callManusTask({
                baseUrl,
                apiKey: keys[idx],
                prompt: prompt || 'Execute this task for Boss Ujwal.',
              });
              providerCursor.set('manus', (idx + 1) % keys.length);
              res.json({
                reply: text,
                providerUsed: 'manus',
                modelUsed: model,
                failoverUsed: attempts > 1,
              });
              return;
            } catch (err) {
              lastErr = err;
              const e = err as { status?: number; message?: string };
              if (isQuotaOrRateLimitError(e?.status, String(e?.message || ''))) {
                keyCooldownUntil.set(`manus:${idx}`, Date.now() + getCooldownMs(String(e?.message || '')));
                continue;
              }
              break;
            }
          }
          continue;
        }

        // Open-source local Ollama (no API key needed!)
        if (providerId === 'ollama') {
          const baseUrl = getProviderBaseUrl('ollama');
          if (!baseUrl) continue;
          attempts++;
          try {
            const text = await callOpenAiCompatibleChat({
              baseUrl,
              model,
              systemPrompt: fullSystemPrompt,
              history: safeHistory,
              prompt: prompt || 'Hello!',
            });
            res.json({
              reply: text || 'Ollama returned an empty response.',
              providerUsed: 'ollama',
              modelUsed: model,
              failoverUsed: attempts > 1,
            });
            return;
          } catch (err) {
            lastErr = err;
            continue;
          }
        }

        // Groq / Meta / OpenRouter / OpenAI-compatible multi-key rotation
        const baseUrl = getProviderBaseUrl(providerId);
        const keys = getProviderKeys(providerId);
        if (!baseUrl || keys.length === 0) continue;

        const startCursor = providerCursor.get(providerId) ?? 0;
        for (let tries = 0; tries < keys.length; tries++) {
          const idx = pickNextAvailableKeyIndex(keys, keyCooldownUntil, providerId, (startCursor + tries) % keys.length, Date.now());
          if (idx === -1) break;
          attempts++;
          try {
            const text = await callOpenAiCompatibleChat({
              baseUrl,
              apiKey: keys[idx],
              model,
              systemPrompt: fullSystemPrompt,
              history: safeHistory,
              prompt: prompt || 'Analyze this image accurately.',
              imageBase64: hasImage ? imageBase64 : undefined,
              imageMimeType: hasImage ? imageMimeType : undefined,
              extraHeaders:
                providerId === 'openrouter'
                  ? { 'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000', 'X-Title': 'Uma AI Assistant' }
                  : undefined,
            });
            providerCursor.set(providerId, (idx + 1) % keys.length);
            res.json({
              reply: text || 'No response text was returned by the model.',
              providerUsed: providerId,
              modelUsed: model,
              failoverUsed: attempts > 1,
            });
            return;
          } catch (err) {
            lastErr = err;
            const e = err as { status?: number; message?: string };
            if (isQuotaOrRateLimitError(e?.status, String(e?.message || ''))) {
              keyCooldownUntil.set(`${providerId}:${idx}`, Date.now() + getCooldownMs(String(e?.message || '')));
              continue;
            }
            break;
          }
        }
      }

      const { status, message: msg } = formatApiError(
        lastErr ?? new Error('All configured AI keys/providers are currently rate-limited. Add backup keys or local Ollama in server env.')
      );
      res.status(status).json({ error: msg });
    } catch (err) {
      const { status, message: msg } = formatApiError(err);
      res.status(status).json({ error: msg });
    }
  });

  // Grounded Web Research Endpoint (free-tier safe using gemini-helium + google_search)
  app.post('/api/research', async (req, res) => {
    if (!ensureApiKey(res)) return;

    const { topic, depth, followUp } = req.body ?? {};
    const cleanTopic = typeof topic === 'string' ? topic.trim() : '';
    if (cleanTopic.length < 3) {
      res.status(400).json({ error: 'Please enter a research topic of at least 3 characters.' });
      return;
    }

    const depthGuide =
      depth === 'technical'
        ? 'Format as a Technical Blueprint with: 1. Executive Summary, 2. Architecture & Technology Stack Table, 3. Trade-offs & Cost/Latency Notes, 4. Step-by-Step Implementation Checklist, 5. Key Risks & Verified Sources.'
        : depth === 'quick'
        ? 'Format as a concise Quick Brief with: 1. Direct Answer, 2. 5 Key Findings with concrete facts, 3. Practical Next Step.'
        : 'Format as a Structured Research Report with: 1. Executive Summary, 2. Detailed Findings (include a Markdown comparison table), 3. Practical Recommendations, 4. Risks & Verification Notes.';

    const promptText = followUp && typeof followUp === 'string' && followUp.trim()
      ? `Original research topic: ${cleanTopic}\n\nFollow-up question / refinement: ${followUp.trim()}\n\nUse live web search to verify recent facts and provide an updated, cited response. ${depthGuide}`
      : `Research the following topic thoroughly using live web search to verify up-to-date facts, versions, and regulations:\n\n"${cleanTopic}"\n\n${depthGuide}`;

    try {
      const gKeys = getProviderKeys('gemini');
      const researchClient = getGeminiClient(gKeys[0] || process.env.GEMINI_API_KEY || '', false);
      const interaction = await researchClient.interactions.create({
        model: 'gemini-helium',
        input: promptText,
        system_instruction: `${UMA_SYSTEM_INSTRUCTION}\n\nCite real facts from search results accurately. Do not fabricate URLs or unverified statistics. Match the user's language style (English or Hinglish) cleanly.`,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const rawInteraction = interaction as unknown as { output_text?: string; steps?: unknown[] };
      const report = extractFullOutputText(rawInteraction);
      const { citations, trace } = extractCitationsAndTrace(rawInteraction);

      res.json({
        report: report || 'Research completed, but no text report was returned.',
        citations,
        trace: trace.length > 0 ? trace : [{ kind: 'Completed', detail: 'Synthesized grounded answer with gemini-helium.' }],
        modelUsed: 'gemini-helium + google_search',
      });
    } catch (err) {
      const { status, message: msg } = formatApiError(err);
      res.status(status).json({ error: msg });
    }
  });

  // In-memory LRU cache & per-model quota cooldowns for fast, reliable voice replies
  const ttsCache = new Map<string, { audioBase64: string; mimeType: string; voice: string; model: string }>();
  const ttsModelCooldownUntil = new Map<string, number>();
  const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;

  function cacheTtsClip(key: string, value: { audioBase64: string; mimeType: string; voice: string; model: string }) {
    if (ttsCache.has(key)) ttsCache.delete(key);
    ttsCache.set(key, value);
    if (ttsCache.size > 40) {
      const oldestKey = ttsCache.keys().next().value;
      if (oldestKey) ttsCache.delete(oldestKey);
    }
  }

  // Neural TTS Endpoint (dual-model failover: gemini-3.8-flash-lite-tts -> gemini-3.8-flash-tts)
  // Tuned for a natural, realistic young Indian female voice with fast fallback when free-tier daily quota is full.
  app.post('/api/tts', async (req, res) => {
    if (!ensureApiKey(res)) return;

    const { text, language, voice } = req.body ?? {};
    const cleanText =
      typeof text === 'string'
        ? text
            .replace(/```[\s\S]*?```/g, ' Code block screen par ready hai. ')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .replace(/https?:\/\/\S+/g, '')
            .replace(/[#*_`~>|[\]{}]/g, ' ')
            .replace(/\s+/g, ' ')
            .slice(0, 900)
            .trim()
        : '';
    if (!cleanText) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const allowedVoices = new Set(['Zephyr', 'Kore']);
    const selectedVoice = typeof voice === 'string' && allowedVoices.has(voice) ? voice : 'Zephyr';
    const ttsLang = language === 'en-IN' ? 'en-IN' : 'hi-IN';
    const cacheKey = `${selectedVoice}|${ttsLang}|${cleanText}`;

    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.json({ ...cached, cached: true });
      return;
    }

    const stylePrompt =
      language === 'en-IN'
        ? 'Speak like a warm, cheerful, caring 20-year-old Indian woman chatting naturally with someone close in everyday Indian English — light, expressive, affectionate yet respectful tone, relaxed conversational pace, gentle smile, authentic Indian accent, never robotic.'
        : 'Speak like a warm, cheerful, caring 20-year-old Indian woman chatting naturally with someone close in everyday Hinglish/Hindi — light, expressive, affectionate yet respectful tone, natural Indian pronunciation and cadence, relaxed conversational pace, gentle smile, completely realistic and never robotic.';

    const now = Date.now();
    let sawQuotaError = false;
    let lastError: unknown = null;

    const ttsKeys = getProviderKeys('gemini');
    for (const model of TTS_MODELS) {
      for (let keyIdx = 0; keyIdx < ttsKeys.length; keyIdx++) {
        const slotKey = `tts:${model}:${keyIdx}`;
        const cooldownEnd = ttsModelCooldownUntil.get(slotKey) ?? 0;
        if (now < cooldownEnd) {
          sawQuotaError = true;
          continue;
        }

        try {
          const ttsClient = getGeminiClient(ttsKeys[keyIdx], true);
          const interaction = await ttsClient.interactions.create(
            {
              model,
              input: [
                {
                  type: 'text',
                  text: cleanText,
                  annotations: [
                    {
                      type: 'speech_metadata',
                      style: stylePrompt,
                    },
                  ],
                },
              ],
              response_format: { type: 'audio' },
              generation_config: {
                speech_config: [
                  {
                    language: ttsLang,
                    voice: selectedVoice,
                  },
                ],
              },
              store: false,
            } as never,
            { timeout: 10000, maxRetries: 0 } as never
          );

          const audio = (interaction as unknown as { output_audio?: { data?: string; mime_type?: string } }).output_audio;
          if (audio?.data) {
            const payload = {
              audioBase64: audio.data,
              mimeType: audio.mime_type || 'audio/wav',
              voice: selectedVoice,
              model,
            };
            cacheTtsClip(cacheKey, payload);
            res.json({ ...payload, cached: false });
            return;
          }
        } catch (err) {
          lastError = err;
          const e = err as { status?: number; message?: string };
          const raw = String(e?.message || '');
          if (isQuotaOrRateLimitError(e?.status, raw)) {
            sawQuotaError = true;
            ttsModelCooldownUntil.set(slotKey, Date.now() + getCooldownMs(raw));
            continue;
          }
        }
      }
    }

    if (sawQuotaError) {
      res.json({
        fallback: true,
        code: 'TTS_QUOTA_EXCEEDED',
        error: 'Neural TTS free-tier limit reached — switching to device Indian female voice.',
      });
      return;
    }

    const { status, message: msg } = formatApiError(lastError ?? new Error('TTS unavailable'));
    res.status(status).json({ error: msg, code: 'TTS_FAILED' });
  });

  // ============================================================================
  // Microsoft 365 / Graph OAuth 2.0 (3P Popup Flow — Server-Side Secrets Only)
  // ============================================================================
  const MS_BASE_COOKIE = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/',
  };
  const MS_STATE_COOKIE = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/auth/callback',
  };
  const MS_SCOPES = [
    'openid',
    'profile',
    'email',
    'User.Read',
    'Files.ReadWrite',
    'Mail.Read',
    'Mail.Send',
    'Calendars.ReadWrite',
    'Tasks.ReadWrite',
  ].join(' ');

  function getMsTenant(): string {
    const raw = (process.env['MICROSOFT_TENANT'] || 'common').trim();
    return /^[a-zA-Z0-9.-]+$/.test(raw) ? raw : 'common';
  }

  function requireMsToken(req: express.Request, res: express.Response): string | null {
    const sid = req.cookies?.[MS_SESSION_COOKIE_NAME] as string | undefined;
    const token = getMsSessionToken(sid);
    if (!token) {
      res.status(401).json({ error: 'Microsoft 365 is not connected. Please connect first.' });
      return null;
    }
    return token;
  }

  async function msGraphFetch<T>(
    urlPath: string,
    token: string,
    init?: RequestInit
  ): Promise<{ ok: boolean; status: number; data: T }> {
    const resp = await fetch(`https://graph.microsoft.com/v1.0${urlPath}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers || {}),
      },
    });
    if (resp.status === 204 || resp.status === 202) {
      return { ok: true, status: resp.status, data: {} as T };
    }
    const data = (await resp.json().catch(() => ({}))) as T;
    return { ok: resp.ok, status: resp.status, data };
  }

  app.get('/api/ms/auth/status', (req, res) => {
    const configured = Boolean(
      process.env['MICROSOFT_CLIENT_ID']?.trim() &&
      process.env['MICROSOFT_CLIENT_SECRET']?.trim()
    );
    const sid = req.cookies?.[MS_SESSION_COOKIE_NAME] as string | undefined;
    res.json({
      configured,
      connected: Boolean(getMsSessionToken(sid)),
    });
  });

  app.get('/api/ms/auth/url', (_req, res) => {
    const clientId = process.env['MICROSOFT_CLIENT_ID']?.trim();
    if (!clientId) {
      res.status(500).json({
        error: 'MICROSOFT_CLIENT_ID is not configured in Settings > Secrets.',
      });
      return;
    }
    const { state, nonce } = createOAuthState();
    res.cookie(MS_STATE_COOKIE_NAME, nonce, {
      ...MS_STATE_COOKIE,
      maxAge: 10 * 60 * 1000,
    });
    const tenant = getMsTenant();
    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: getRedirectUri('/auth/callback'),
      response_mode: 'query',
      scope: MS_SCOPES,
      state,
      prompt: 'select_account',
    });
    res.json({
      url: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize?${params.toString()}`,
    });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const errorDesc =
      typeof req.query['error_description'] === 'string' ? req.query['error_description'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[MS_STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(MS_STATE_COOKIE_NAME, MS_STATE_COOKIE);

    if (error || !code || !consumeOAuthState(state, stateNonce)) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, errorDesc || error || 'Invalid OAuth state'));
      return;
    }

    try {
      const tenant = getMsTenant();
      const tokenResp = await fetch(
        `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
        {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            client_id: process.env['MICROSOFT_CLIENT_ID'] || '',
            client_secret: process.env['MICROSOFT_CLIENT_SECRET'] || '',
            grant_type: 'authorization_code',
            code,
            redirect_uri: getRedirectUri('/auth/callback'),
            scope: MS_SCOPES,
          }),
        }
      );
      const tokenData = (await tokenResp.json().catch(() => ({}))) as {
        access_token?: string;
        error_description?: string;
        error?: string;
      };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
      }
      const sessionId = crypto.randomBytes(32).toString('hex');
      saveMsSessionToken(sessionId, tokenData.access_token);
      res.cookie(MS_SESSION_COOKIE_NAME, sessionId, {
        ...MS_BASE_COOKIE,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      console.error('Microsoft OAuth callback error:', err);
      res.status(500).type('html').send(renderOAuthCallbackHtml(false, 'Token exchange failed'));
    }
  });

  app.post('/api/ms/auth/logout', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[MS_SESSION_COOKIE_NAME] as string | undefined;
    deleteMsSessionToken(sid);
    res.clearCookie(MS_SESSION_COOKIE_NAME, MS_BASE_COOKIE);
    res.json({ ok: true });
  });

  app.get('/api/ms/profile', async (req, res) => {
    const token = requireMsToken(req, res);
    if (!token) return;
    try {
      const r = await msGraphFetch<Record<string, unknown>>(
        '/me?$select=displayName,mail,userPrincipalName',
        token
      );
      res.status(r.status).json(r.data);
    } catch {
      res.status(500).json({ error: 'Failed to load Microsoft profile.' });
    }
  });

  app.get('/api/ms/drive', async (req, res) => {
    const token = requireMsToken(req, res);
    if (!token) return;
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
    try {
      const pathPart = q
        ? `/me/drive/root/search(q='${encodeURIComponent(q.replace(/'/g, "''"))}')?$top=20&$select=id,name,size,lastModifiedDateTime,webUrl,file,folder`
        : '/me/drive/root/children?$top=20&$select=id,name,size,lastModifiedDateTime,webUrl,file,folder';
      const r = await msGraphFetch<{ value?: unknown[] }>(pathPart, token);
      res.status(r.status).json(r.data);
    } catch {
      res.status(500).json({ error: 'Failed to list OneDrive files.' });
    }
  });

  app.get('/api/ms/excel/sheets', async (req, res) => {
    const token = requireMsToken(req, res);
    if (!token) return;
    const itemId = typeof req.query['itemId'] === 'string' ? req.query['itemId'].trim() : '';
    if (!itemId || !/^[a-zA-Z0-9!_-]+$/.test(itemId)) {
      res.status(400).json({ error: 'Valid OneDrive Excel itemId is required.' });
      return;
    }
    try {
      const r = await msGraphFetch(
        `/me/drive/items/${encodeURIComponent(itemId)}/workbook/worksheets?$select=id,name`,
        token
      );
      res.status(r.status).json(r.data);
    } catch {
      res.status(500).json({ error: 'Failed to read Excel worksheets.' });
    }
  });

  app.get('/api/ms/excel/range', async (req, res) => {
    const token = requireMsToken(req, res);
    if (!token) return;
    const itemId = typeof req.query['itemId'] === 'string' ? req.query['itemId'].trim() : '';
    const sheet = typeof req.query['sheet'] === 'string' ? req.query['sheet'].trim() : 'Sheet1';
    const address =
      typeof req.query['address'] === 'string' && /^[A-Za-z0-9:]+$/.test(req.query['address'])
        ? req.query['address']
        : 'A1:F15';
    if (!itemId || !/^[a-zA-Z0-9!_-]+$/.test(itemId)) {
      res.status(400).json({ error: 'Valid OneDrive Excel itemId is required.' });
      return;
    }
    try {
      const safeSheet = encodeURIComponent(sheet.replace(/'/g, "''"));
      const r = await msGraphFetch(
        `/me/drive/items/${encodeURIComponent(itemId)}/workbook/worksheets('${safeSheet}')/range(address='${address}')?$select=address,values,text`,
        token
      );
      res.status(r.status).json(r.data);
    } catch {
      res.status(500).json({ error: 'Failed to read Excel range.' });
    }
  });

  app.patch('/api/ms/excel/range', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const token = requireMsToken(req, res);
    if (!token) return;
    const { itemId, sheet, address, values } = req.body ?? {};
    if (
      typeof itemId !== 'string' ||
      !/^[a-zA-Z0-9!_-]+$/.test(itemId) ||
      typeof sheet !== 'string' ||
      !sheet.trim() ||
      typeof address !== 'string' ||
      !/^[A-Za-z0-9:]+$/.test(address) ||
      !Array.isArray(values)
    ) {
      res.status(400).json({ error: 'Valid itemId, sheet, address, and values array are required.' });
      return;
    }
    try {
      const safeSheet = encodeURIComponent(sheet.trim().replace(/'/g, "''"));
      const r = await msGraphFetch(
        `/me/drive/items/${encodeURIComponent(itemId)}/workbook/worksheets('${safeSheet}')/range(address='${address}')`,
        token,
        { method: 'PATCH', body: JSON.stringify({ values }) }
      );
      res.status(r.status).json(r.data);
    } catch {
      res.status(500).json({ error: 'Failed to update Excel range.' });
    }
  });

  app.get('/api/ms/mail', async (req, res) => {
    const token = requireMsToken(req, res);
    if (!token) return;
    try {
      const r = await msGraphFetch(
        '/me/messages?$top=10&$select=id,subject,from,receivedDateTime,bodyPreview,webLink&$orderby=receivedDateTime desc',
        token
      );
      res.status(r.status).json(r.data);
    } catch {
      res.status(500).json({ error: 'Failed to load Outlook messages.' });
    }
  });

  app.post('/api/ms/mail/send', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const token = requireMsToken(req, res);
    if (!token) return;
    const { to, subject, body } = req.body ?? {};
    if (typeof to !== 'string' || !to.includes('@') || typeof body !== 'string' || !body.trim()) {
      res.status(400).json({ error: 'Valid recipient email and body are required.' });
      return;
    }
    try {
      const r = await msGraphFetch('/me/sendMail', token, {
        method: 'POST',
        body: JSON.stringify({
          message: {
            subject: typeof subject === 'string' && subject.trim() ? subject.trim() : '(No Subject)',
            body: { contentType: 'Text', content: body.slice(0, 8000) },
            toRecipients: [{ emailAddress: { address: to.trim() } }],
          },
        }),
      });
      res.status(r.ok ? 200 : r.status).json(r.ok ? { ok: true } : r.data);
    } catch {
      res.status(500).json({ error: 'Failed to send Outlook email.' });
    }
  });

  app.get('/api/ms/calendar', async (req, res) => {
    const token = requireMsToken(req, res);
    if (!token) return;
    try {
      const r = await msGraphFetch(
        '/me/events?$top=10&$select=id,subject,start,end,webLink&$orderby=start/dateTime asc',
        token
      );
      res.status(r.status).json(r.data);
    } catch {
      res.status(500).json({ error: 'Failed to load Outlook calendar events.' });
    }
  });

  app.get('/api/ms/todo', async (req, res) => {
    const token = requireMsToken(req, res);
    if (!token) return;
    try {
      const lists = await msGraphFetch<{ value?: Array<{ id: string; displayName: string }> }>(
        '/me/todo/lists?$top=5',
        token
      );
      const firstId = lists.data?.value?.[0]?.id;
      if (!firstId) {
        res.json({ listName: 'Tasks', value: [] });
        return;
      }
      const tasks = await msGraphFetch<{ value?: unknown[] }>(
        `/me/todo/lists/${encodeURIComponent(firstId)}/tasks?$top=20&$select=id,title,status,importance`,
        token
      );
      res.status(tasks.status).json({
        listId: firstId,
        listName: lists.data?.value?.[0]?.displayName || 'Tasks',
        value: tasks.data?.value || [],
      });
    } catch {
      res.status(500).json({ error: 'Failed to load Microsoft To Do tasks.' });
    }
  });

  app.post('/api/ms/todo', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const token = requireMsToken(req, res);
    if (!token) return;
    const { listId, title } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }
    try {
      let targetListId = typeof listId === 'string' && listId.trim() ? listId.trim() : '';
      if (!targetListId) {
        const lists = await msGraphFetch<{ value?: Array<{ id: string }> }>('/me/todo/lists?$top=1', token);
        targetListId = lists.data?.value?.[0]?.id || '';
      }
      if (!targetListId) {
        res.status(404).json({ error: 'No Microsoft To Do list found.' });
        return;
      }
      const r = await msGraphFetch(
        `/me/todo/lists/${encodeURIComponent(targetListId)}/tasks`,
        token,
        { method: 'POST', body: JSON.stringify({ title: title.trim().slice(0, 200) }) }
      );
      res.status(r.status).json(r.data);
    } catch {
      res.status(500).json({ error: 'Failed to add Microsoft To Do task.' });
    }
  });

  // ============================================================================
  // Autonomous Web Browser / Internet Explorer (Grounded Surf + Safe URL Reader)
  // ============================================================================
  async function assertPublicDnsResolution(hostname: string): Promise<boolean> {
    const clean = hostname.replace(/^\[|\]$/g, '');
    if (isPrivateOrBlockedIp(clean)) return false;
    try {
      const records = await dns.lookup(clean, { all: true });
      if (records.length === 0) return false;
      return records.every((rec) => !isPrivateOrBlockedIp(rec.address));
    } catch {
      return false;
    }
  }

  app.post('/api/browse', async (req, res) => {
    const { mode, query, url } = req.body ?? {};

    // Mode 1: Safe URL Reader (SSRF-guarded public page fetcher + readable extractor + optional AI summary)
    if (mode === 'url' || (typeof url === 'string' && url.trim())) {
      const targetRaw = typeof url === 'string' && url.trim() ? url.trim() : '';
      const check = validateSafePublicUrl(targetRaw);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }

      try {
        let currentUrl = check.url;
        let finalResp: Response | null = null;
        for (let hops = 0; hops < 4; hops++) {
          const safeHost = await assertPublicDnsResolution(currentUrl.hostname);
          if (!safeHost) {
            res.status(400).json({ error: 'Blocked private or unresolvable host.' });
            return;
          }
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 12000);
          try {
            const resp = await fetch(currentUrl.toString(), {
              redirect: 'manual',
              headers: {
                'User-Agent': 'UmaWebExplorer/1.0 (+https://uma-assistant.local)',
                Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
              },
              signal: controller.signal,
            });
            if ([301, 302, 303, 307, 308].includes(resp.status)) {
              const loc = resp.headers.get('location');
              if (!loc) break;
              const nextCheck = validateSafePublicUrl(new URL(loc, currentUrl).toString());
              if (!nextCheck.ok) {
                res.status(400).json({ error: 'Redirect to a disallowed address was blocked.' });
                return;
              }
              currentUrl = nextCheck.url;
              continue;
            }
            finalResp = resp;
            break;
          } finally {
            clearTimeout(timer);
          }
        }

        if (!finalResp || !finalResp.ok) {
          res.status(finalResp?.status === 404 ? 404 : 502).json({
            error: `Could not read page (HTTP ${finalResp?.status || 'error'}).`,
          });
          return;
        }

        const ctype = finalResp.headers.get('content-type') || '';
        if (!/text\/html|text\/plain|application\/xhtml/i.test(ctype)) {
          res.status(415).json({ error: 'Only public HTML or plain-text web pages are supported.' });
          return;
        }

        const rawText = (await finalResp.text()).slice(0, 1_200_000);
        const extracted = /html/i.test(ctype)
          ? extractReadablePage(rawText, currentUrl.toString())
          : {
              title: currentUrl.hostname,
              excerpt: rawText.slice(0, 4500),
              headings: [],
              links: [],
            };

        let summary = '';
        const gKeys = getProviderKeys('gemini');
        if (gKeys.length > 0 && extracted.excerpt.length > 40) {
          try {
            const ai = getGeminiClient(gKeys[0], false);
            const inter = await ai.interactions.create(
              {
                model: 'gemini-helium',
                input: `Summarize this web page clearly for Boss Ujwal in concise Hinglish/English bullet points (no fabrication):\nURL: ${currentUrl.toString()}\nTitle: ${extracted.title}\nContent:\n${extracted.excerpt.slice(0, 3500)}`,
                store: false,
              },
              { timeout: 6000, maxRetries: 0 } as never
            );
            summary = extractFullOutputText(inter as unknown as { output_text?: string; steps?: unknown[] });
          } catch {
            // Leave summary blank if AI quota is hit — still return extracted page!
          }
        }

        res.json({
          mode: 'url',
          url: currentUrl.toString(),
          title: extracted.title,
          summary,
          excerpt: extracted.excerpt,
          headings: extracted.headings,
          links: extracted.links,
          citations: [{ title: extracted.title, url: currentUrl.toString() }],
        });
        return;
      } catch {
        res.status(500).json({ error: 'Failed to open that web page. Check the URL and try again.' });
        return;
      }
    }

    // Mode 2: Autonomous Web Surf / Search (grounded live search with real citations)
    const cleanQuery = typeof query === 'string' ? query.trim() : '';
    if (cleanQuery.length < 2) {
      res.status(400).json({ error: 'Enter a search topic or a public URL to browse.' });
      return;
    }
    if (!ensureApiKey(res)) return;
    try {
      const gKeys = getProviderKeys('gemini');
      const ai = getGeminiClient(gKeys[0] || process.env.GEMINI_API_KEY || '', false);
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Explore the live web for: "${cleanQuery}". Give a crisp, practical summary with key facts, steps, or links in Hinglish/English matching the user's style.`,
        system_instruction: `${UMA_SYSTEM_INSTRUCTION}\nCite real facts accurately from search results. Never fabricate URLs.`,
        tools: [{ type: 'google_search' }],
        store: false,
      });
      const rawInter = interaction as unknown as { output_text?: string; steps?: unknown[] };
      const summary = extractFullOutputText(rawInter);
      const { citations, trace } = extractCitationsAndTrace(rawInter);
      res.json({
        mode: 'surf',
        query: cleanQuery,
        title: cleanQuery,
        summary,
        excerpt: '',
        headings: [],
        links: citations.map((c) => ({ title: c.title, url: c.url })),
        citations,
        trace,
      });
    } catch (err) {
      const { status, message: msg } = formatApiError(err);
      res.status(status).json({ error: msg });
    }
  });

  if (!isProd) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // When HMR is disabled in Cloud Run preview, keep Vite's style/DOM helpers
    // intact while preventing @vite/client from opening a failing WebSocket.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed?.code) {
          next();
          return;
        }
        const patched = transformed.code
          .replace(/await wsTransport\.connect\(handlers\);/g, 'return;')
          .replace(/ws\.send\(JSON\.stringify\(data\)\);/g, 'ws?.send(JSON.stringify(data));');
        res.set('Cache-Control', 'no-store').type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Uma server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Uma server:', err);
  process.exit(1);
});
