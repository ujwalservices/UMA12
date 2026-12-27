import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared Gemini client for Interactions API
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated v1beta client for TTS (gemini-3.8-flash-lite-tts)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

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
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
      model: 'gemini-helium',
      deepResearchMode: 'grounded_search_free_tier',
    });
  });

  // Multimodal Chat / Voice / Coding / Vision Endpoint
  app.post('/api/chat', async (req, res) => {
    if (!ensureApiKey(res)) return;

    const { message, history, imageBase64, imageMimeType, language, profile } = req.body ?? {};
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

      const inputSteps: Array<Record<string, unknown>> = [];

      if (Array.isArray(history)) {
        const recent = history.slice(-8);
        for (const turn of recent) {
          if (!turn || typeof turn.text !== 'string' || !turn.text.trim()) continue;
          if (turn.role === 'user') {
            inputSteps.push({
              type: 'user_input',
              content: [{ type: 'text', text: turn.text.slice(0, 3000) }],
            });
          } else if (turn.role === 'assistant') {
            inputSteps.push({
              type: 'model_output',
              content: [{ type: 'text', text: turn.text.slice(0, 3000) }],
            });
          }
        }
      }

      const currentContent: Array<Record<string, unknown>> = [];
      if (typeof imageBase64 === 'string' && imageBase64.length > 0 && typeof imageMimeType === 'string') {
        const allowedMimes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
        if (!allowedMimes.includes(imageMimeType)) {
          res.status(400).json({ error: 'Unsupported image type. Use PNG, JPEG, WebP, or GIF.' });
          return;
        }
        currentContent.push({
          type: 'image',
          mime_type: imageMimeType,
          data: imageBase64,
        });
      }
      currentContent.push({
        type: 'text',
        text: prompt || 'Analyze this image in detail and explain key findings or actionable steps.',
      });

      const interactionInput =
        inputSteps.length > 0
          ? [...inputSteps, { type: 'user_input', content: currentContent }]
          : currentContent;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: interactionInput as never,
        system_instruction: `${UMA_SYSTEM_INSTRUCTION}\n\n${personaBlock}\n\nLanguage preference: ${langHint}`,
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
      });

      const text = extractFullOutputText(interaction as unknown as { output_text?: string; steps?: unknown[] });
      res.json({
        reply: text || 'No response text was returned by the model.',
        modelUsed: 'gemini-helium',
      });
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
      const interaction = await ai.interactions.create({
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

    for (const model of TTS_MODELS) {
      const cooldownEnd = ttsModelCooldownUntil.get(model) ?? 0;
      if (now < cooldownEnd) {
        sawQuotaError = true;
        continue;
      }

      try {
        const interaction = await audioAi.interactions.create(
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
        if (e?.status === 429 || /RESOURCE_EXHAUSTED|quota|Rate limit/i.test(raw)) {
          sawQuotaError = true;
          // Pause retrying this exhausted model briefly so future requests fail over instantaneously
          const cooldownMs = /per day/i.test(raw) ? 10 * 60 * 1000 : 45 * 1000;
          ttsModelCooldownUntil.set(model, Date.now() + cooldownMs);
          continue;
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
