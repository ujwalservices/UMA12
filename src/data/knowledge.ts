export interface AiCategory {
  id: string;
  index: string;
  name: string;
  hindiSummary: string;
  examples: string;
  umaUsage: string;
  promptTemplate: string;
  iconName: string;
}

export interface AiSkillTrack {
  id: 'non-tech' | 'tech' | 'business';
  title: string;
  subtitle: string;
  skills: Array<{
    id: string;
    name: string;
    description: string;
    practicePrompt: string;
  }>;
}

export interface ArchitectureLayer {
  id: string;
  index: string;
  title: string;
  role: string;
  technologies: string[];
  latencyProfile: string;
  details: string;
  androidNote: string;
}

export const AI_CATEGORIES: AiCategory[] = [
  {
    id: 'generative-ai',
    index: '01',
    name: 'Generative AI',
    hindiSummary: 'Text, image, video, aur code naye sire se banana (jaise ChatGPT, Midjourney, Gemini).',
    examples: 'Reports, marketing copy, SQL queries, Python scripts, product visuals',
    umaUsage: 'Powers Uma’s coding, reporting, tax explanations, and content drafting workflows.',
    promptTemplate: 'Mujhe ek professional Q4 sales report draft karo with executive summary, key risks, aur next-quarter action table.',
    iconName: 'PenTool',
  },
  {
    id: 'machine-learning',
    index: '02',
    name: 'Machine Learning',
    hindiSummary: 'Historical data se patterns seekhkar future predictions karna.',
    examples: 'Demand forecasting, churn prediction, spam filtering, credit scoring',
    umaUsage: 'Guides feature engineering, scikit-learn pipelines, and forecasting scripts.',
    promptTemplate: 'Python scikit-learn me sales forecasting ke liye RandomForest regression pipeline code likho with cross-validation.',
    iconName: 'TrendingUp',
  },
  {
    id: 'deep-learning',
    index: '03',
    name: 'Deep Learning',
    hindiSummary: 'Multi-layer neural networks se complex AI solve karna (self-driving cars, voice recognition).',
    examples: 'Transformers, CNNs, speech models, autonomous perception',
    umaUsage: 'Designs PyTorch/TensorFlow model architectures and training checklists.',
    promptTemplate: 'Transformer attention mechanism aur self-driving perception network ko simple Hinglish me samjhao.',
    iconName: 'Network',
  },
  {
    id: 'nlp',
    index: '04',
    name: 'NLP',
    hindiSummary: 'Insaan ki bhasha samajhna, likhna, translate karna, aur summarize karna.',
    examples: 'Multilingual chatbots, Hindi/Hinglish intent parsing, document QA',
    umaUsage: 'Parses voice commands in Hindi, Hinglish, and English into real actions.',
    promptTemplate: 'Hindi aur English mixed customer feedback ka sentiment analysis aur intent extraction pipeline design karo.',
    iconName: 'MessageSquareText',
  },
  {
    id: 'computer-vision',
    index: '05',
    name: 'Computer Vision',
    hindiSummary: 'Photos aur videos dekhkar objects, text, faces, aur anomalies samajhna.',
    examples: 'OCR invoice scan, CCTV safety monitoring, defect inspection, face scan',
    umaUsage: 'Upload an image directly in Uma’s chat to inspect diagrams, bills, or code screenshots.',
    promptTemplate: 'Invoice aur receipt OCR scan karke GST fields extract karne ka Computer Vision architecture batao.',
    iconName: 'Eye',
  },
  {
    id: 'agentic-ai',
    index: '06',
    name: 'Agentic AI',
    hindiSummary: 'Goals samajhkar khud multi-step tasks, tool calls, aur workflows execute karna.',
    examples: 'Automated research, task routing, API orchestration, code review loops',
    umaUsage: 'Executes in-app commands (tab switching, task creation, tax estimation, web research).',
    promptTemplate: 'Ek Agentic AI workflow design karo jo daily email invoices padhe, GST check kare, aur Google Sheet update kare.',
    iconName: 'Workflow',
  },
  {
    id: 'speech-audio',
    index: '07',
    name: 'Speech & Audio AI',
    hindiSummary: 'Voice recognition (STT), natural voice output (TTS), aur voice cloning.',
    examples: 'Hands-free assistants, call transcription, multilingual dubbing, podcasts',
    umaUsage: 'Drives Uma’s microphone command listener, audio-reactive avatar, and spoken responses.',
    promptTemplate: 'Low-latency Hindi voice assistant ke liye STT -> LLM -> TTS streaming pipeline aur latency targets batao.',
    iconName: 'AudioLines',
  },
  {
    id: 'robotics',
    index: '08',
    name: 'Robotics',
    hindiSummary: 'Physical sensors, actuators, aur machines/robots ko intelligent control dena.',
    examples: 'ROS 2 navigation, robotic arms, warehouse bots, smart IoT control',
    umaUsage: 'Plans ROS 2 node graphs, MQTT hardware bridges, and sensor fusion logic.',
    promptTemplate: 'ROS 2 aur ESP32 use karke voice-controlled home automation robot ka architecture aur safety fail-safe batao.',
    iconName: 'Bot',
  },
  {
    id: 'edge-ai',
    index: '09',
    name: 'Edge AI',
    hindiSummary: 'Bina internet ke seedha phone, laptop, ya IoT device par fast AI chalana.',
    examples: 'On-device wake word, TensorFlow Lite, Gemini Nano, MediaPipe, offline OCR',
    umaUsage: 'Offline command parser and PWA service worker caching run locally in the browser.',
    promptTemplate: 'Android phone par bina internet offline AI chalane ke liye TensorFlow Lite, ONNX Runtime, aur Gemini Nano compare karo.',
    iconName: 'Cpu',
  },
];

export const AI_SKILL_TRACKS: AiSkillTrack[] = [
  {
    id: 'non-tech',
    title: 'Non-Tech Skills',
    subtitle: 'Productivity, creative execution, and no-code automation for everyday work.',
    skills: [
      {
        id: 'nt-prompt',
        name: 'Prompt Engineering',
        description: 'Clear role, context, constraints, and output formats (tables, JSON, Hinglish summaries).',
        practicePrompt: 'Mujhe ek reusable prompt template do jo kisi bhi business problem ko executive summary + 5 action items me badle.',
      },
      {
        id: 'nt-tools',
        name: 'AI Tools (ChatGPT / Canva)',
        description: 'Combining writing assistants with visual layout tools for fast decks, flyers, and proposals.',
        practicePrompt: 'Ek local business ke liye Instagram launch campaign aur Canva slide-by-slide copy plan banao.',
      },
      {
        id: 'nt-content',
        name: 'Content Creation',
        description: 'Scripts, newsletters, Hindi/English social threads, and editorial calendars.',
        practicePrompt: 'Small business owners ke liye AI tools par 5-day YouTube Shorts script series likho.',
      },
      {
        id: 'nt-nocode',
        name: 'No-Code Automation (Zapier / Make)',
        description: 'Connecting forms, Gmail, WhatsApp webhooks, and Sheets without writing boilerplate.',
        practicePrompt: 'Make.com scenario step-by-step likho: New Google Form lead -> AI summary -> WhatsApp alert + Sheet log.',
      },
      {
        id: 'nt-factcheck',
        name: 'Fact-Checking',
        description: 'Cross-checking numbers, citations, tax laws, and dates against primary sources.',
        practicePrompt: 'AI-generated financial report verify karne ke liye ek 8-point fact-checking checklist banao.',
      },
    ],
  },
  {
    id: 'tech',
    title: 'Tech Skills',
    subtitle: 'Engineering stack for building, integrating, and deploying production AI apps.',
    skills: [
      {
        id: 't-python-sql',
        name: 'Python / SQL',
        description: 'Core data pipelines, FastAPI backends, joins, window functions, and analytical queries.',
        practicePrompt: 'Monthly revenue growth aur top 5 customers nikalne ke liye SQL window function + Python FastAPI endpoint likho.',
      },
      {
        id: 't-data',
        name: 'Data Analysis',
        description: 'Cleaning raw CSV/Excel data, outlier detection, KPI reporting, and visualizations.',
        practicePrompt: 'Pandas se messy sales CSV clean karke automated KPI report banane ka script do.',
      },
      {
        id: 't-ml',
        name: 'ML Frameworks (PyTorch / TensorFlow)',
        description: 'Training loops, transfer learning, quantization for Edge/Android, and evaluation.',
        practicePrompt: 'PyTorch model ko mobile Edge deployment ke liye quantize aur export karne ke steps batao.',
      },
      {
        id: 't-rag',
        name: 'AI API Integration (RAG / LangChain)',
        description: 'Chunking documents, vector embeddings, hybrid search, function calling, and citations.',
        practicePrompt: 'Company PDFs par citation-backed RAG chatbot banane ka complete architecture aur pseudocode do.',
      },
      {
        id: 't-cloud',
        name: 'Cloud Deployment',
        description: 'Docker containers, Cloud Run, serverless APIs, secrets handling, and monitoring.',
        practicePrompt: 'Node + Express + React AI app ko Docker aur Cloud Run par deploy karne ka production Dockerfile likho.',
      },
    ],
  },
  {
    id: 'business',
    title: 'Business Skills',
    subtitle: 'Strategic planning, ROI framing, governance, and responsible AI rollout.',
    skills: [
      {
        id: 'b-strategy',
        name: 'AI Strategy',
        description: 'Aligning AI investments with cost reduction, revenue speed, and team readiness.',
        practicePrompt: 'Ek 50-person service company ke liye 90-day AI adoption roadmap aur realistic ROI metrics banao.',
      },
      {
        id: 'b-usecase',
        name: 'Use-Case Planning',
        description: 'Ranking automation ideas by business value, data availability, and human oversight.',
        practicePrompt: 'Customer support, billing, aur HR ke 6 AI use-cases ko effort vs impact matrix me rank karo.',
      },
      {
        id: 'b-ethics',
        name: 'Data Privacy & Ethics',
        description: 'DPDP Act / GDPR compliance, PII redaction, human-in-the-loop approvals, and bias audits.',
        practicePrompt: 'Voice AI app ke liye India DPDP Act ke hisab se privacy, consent, aur safety guardrails checklist do.',
      },
    ],
  },
];

export const ARCHITECTURE_LAYERS: ArchitectureLayer[] = [
  {
    id: 'ui-avatar',
    index: '01',
    title: 'Voice & Live Avatar Interface',
    role: 'Captures speech commands, shows real-time audio-reactive Uma avatar, and speaks answers aloud.',
    technologies: ['React 19', 'HTML5 Canvas Waveform', 'Web Speech API (STT/TTS)', 'PWA Manifest + Workbox'],
    latencyProfile: '< 120 ms UI reaction',
    details:
      'Runs smoothly on Android phones and desktops. Supports Hindi, Hinglish, and English voice input, visual speaking/thinking/listening states, and instant code/report rendering without page reloads.',
    androidNote: 'In a native Android APK wrapper (Capacitor/TWA), swap in Android SpeechRecognizer and foreground wake-word services for background listening.',
  },
  {
    id: 'device-bridge',
    index: '02',
    title: 'Device Control & Intent Bridge',
    role: 'Maps natural voice commands into safe device and workspace actions.',
    technologies: ['Intent Parser', 'Web Battery / Share / Clipboard APIs', 'tel: / mailto: / sms: Deep Links', 'Android AccessibilityService (APK)'],
    latencyProfile: '< 20 ms local parsing',
    details:
      'Deterministic command routing executes locally before hitting any remote model—tab switching, tax estimation, task logging, dialer/email preparation, and audio mute controls work instantaneously and even offline.',
    androidNote: 'Full OS control (opening apps, toggling Wi-Fi/flashlight, reading notifications) requires native Android permissions inside a signed APK built with Kotlin or Capacitor plugins.',
  },
  {
    id: 'api-gateway',
    index: '03',
    title: 'Backend API Gateway',
    role: 'Secures API keys server-side, validates inputs, and routes chat, vision, research, and TTS calls.',
    technologies: ['Node.js 22', 'Express 4', 'TypeScript', 'Rate limiting & JSON validation'],
    latencyProfile: '15–40 ms overhead',
    details:
      'Keeps all credentials strictly inside server environment variables. Exposes clean REST endpoints: /api/chat (multimodal text/vision), /api/research (Google Search grounding), and /api/tts (voice synthesis).',
    androidNote: 'Your compiled Android APK connects to this HTTPS backend (Cloud Run / Railway / Render) while keeping your Gemini key off the phone.',
  },
  {
    id: 'reasoning-engine',
    index: '04',
    title: 'Reasoning & Tool Engine',
    role: 'Handles complex coding, tax explanations, report drafting, Computer Vision analysis, and grounded search.',
    technologies: ['@google/genai Interactions API', 'gemini-helium', 'Google Search Grounding', 'gemini-3.8-flash-lite-tts'],
    latencyProfile: '0.8–3.5 s first response',
    details:
      'Uses structured system instructions tailored to Uma’s Hinglish/Hindi persona and domain knowledge. Grounded Research pulls live cited web sources. Deep Research Agent (deep-research-preview-04-2026) can be enabled later with a billing-enabled API key.',
    androidNote: 'Streaming/chunked responses keep voice assistants responsive on 4G/5G mobile networks.',
  },
  {
    id: 'memory-reports',
    index: '05',
    title: 'Knowledge, Tasks & Report Store',
    role: 'Persists chat transcripts, research reports, AI skill checklists, and tax/task items across sessions.',
    technologies: ['localStorage (offline-ready)', 'Markdown / CSV Export', 'Optional Firestore / PostgreSQL + pgvector RAG'],
    latencyProfile: '< 5 ms local read/write',
    details:
      'Ships zero-friction with local persistence so Uma works offline immediately. For multi-device sync, team permissions, or document RAG search, plug in Firestore or PostgreSQL with embeddings (gemini-embedding-2).',
    androidNote: 'Capacitor Preferences / SQLite encrypts sensitive tax and business notes natively on Android.',
  },
  {
    id: 'edge-ai',
    index: '06',
    title: 'Edge AI & Offline Fallback Layer',
    role: 'Keeps core navigation, tax math, command parsing, and cached UI working with zero internet.',
    technologies: ['Workbox Service Worker', 'Local Rule Parser', 'Pure TS Tax/GST Engine', 'Future: TensorFlow Lite / Gemini Nano'],
    latencyProfile: '0 ms network dependency',
    details:
      'Calculations (Income Tax, GST), skill guides, architecture specs, saved tasks, and voice navigation intents execute completely on-device so Uma stays dependable in low-signal environments.',
    androidNote: 'Bundle quantized ONNX / LiteRT models (e.g., Whisper-tiny for offline STT) when shipping a standalone native Android APK.',
  },
];

export const BUBBLEWRAP_COMMANDS = `# 1. Install Bubblewrap CLI (Google's official PWA -> Android APK tool)
npm install -g @bubblewrap/cli

# 2. Initialize Android project from Uma's live HTTPS URL
bubblewrap init --manifest="https://YOUR-DEPLOYED-UMA-URL/manifest.webmanifest"

# 3. Build signed Android APK + AAB
bubblewrap build

# Output: app-release-signed.apk (install directly on Android!)`;

export const CAPACITOR_COMMANDS = `# 1. Install Capacitor packages locally (capacitor.config.ts is already ready!)
npm install @capacitor/core @capacitor/cli @capacitor/android

# 2. Build Uma web bundle and generate Android Studio project
npm run build
npx cap add android

# 3. Copy android-native/*.kt -> android/app/src/main/java/com/uma/assistant/
#    Register UmaDevicePlugin in MainActivity.kt & merge AndroidManifest.permissions.xml
npx cap sync android

# 4. Open in Android Studio & compile APK (Build -> Build APK(s))
npx cap open android`;
