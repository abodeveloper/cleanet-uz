import type { LlmProvider } from './llm.types';

/**
 * AI yordamchi UCH+ ish qiladi va har biriga boshqa turdagi model kerak:
 *  - `chat`   — savolga javob (reja, amal, javob);
 *  - `embed`  — qidiruv: bilim bazasidan mos bo'limni topish (embedding);
 *  - `speech` — ovozni matnga aylantirish (STT);
 *  - `tts`    — matnni ovozga aylantirish (TTS, tugma bilan).
 *
 * Hamma provayder hamma ishni qila olmaydi: Claude'da embedding ham, audio
 * kirish ham yo'q. Azure Speech — LLM emas, faqat speech/tts. Ilgari
 * «qidiruv va ovoz — doim Gemini» yashirin qoida edi; endi har ish uchun
 * provayder ochiq tanlanadi. Kalit yo'q bo'lsa ish O'CHIQ — boshqa kalitga
 * jim o'tilmaydi.
 *
 * Ovozda DeepInfra ATAYLAB yo'q: uning Whisper xizmati faqat mp3/wav
 * qabul qiladi, brauzer esa webm yozadi. Azure Fast Transcription webm
 * qabul qiladi — shuning uchun speech ro'yxatida.
 */
export const AI_TASKS = ['chat', 'embed', 'speech', 'tts'] as const;
export type AiTask = (typeof AI_TASKS)[number];

/** Yordamchi ishlari (suhbatdan tashqari) — sozlamada tanlanadi. */
export type AiSideTask = Exclude<AiTask, 'chat'>;

/**
 * Side-task provayderi: suhbat LLM'lari + Azure Speech (faqat audio).
 * Chat `LlmProvider` da qoladi — Azure suhbat qila olmaydi.
 */
export type SideTaskProvider = LlmProvider | 'azure';

export const AI_TASK_PROVIDERS: Record<
  AiSideTask,
  readonly SideTaskProvider[]
> = {
  embed: ['gemini', 'deepinfra'],
  speech: ['gemini', 'azure'],
  // TTS: Azure (o'zbek Madina/Sardor) yoki Gemini (generateContent AUDIO).
  tts: ['azure', 'gemini'],
};

/** Provayder tanlovi yoki ish o'chiq. */
export type AiTaskChoice = SideTaskProvider | 'off';

export const DEFAULT_EMBED_MODELS: Partial<Record<SideTaskProvider, string>> = {
  gemini: 'gemini-embedding-001',
  deepinfra: 'Qwen/Qwen3-Embedding-8B',
};

/** Azure STT — Fast Transcription (model nomi hisob/jurnal uchun). */
export const DEFAULT_AZURE_SPEECH_MODEL = 'azure-fast-transcription';

/** Azure TTS ovozlari (uz-UZ). */
export const AZURE_TTS_VOICES = [
  'uz-UZ-MadinaNeural',
  'uz-UZ-SardorNeural',
] as const;
export type AzureTtsVoice = (typeof AZURE_TTS_VOICES)[number];
export const DEFAULT_AZURE_TTS_VOICE: AzureTtsVoice = 'uz-UZ-MadinaNeural';

export function isAzureTtsVoice(
  raw: string | null | undefined,
): raw is AzureTtsVoice {
  return (AZURE_TTS_VOICES as readonly string[]).includes(raw ?? '');
}

/**
 * Gemini TTS — `generateContent` + `responseModalities: ["AUDIO"]`. Model
 * nomi suhbat modelidan farqli (audio chiqishli TTS modeli), shuning uchun
 * alohida default. Ovozlar Gemini kutubxonasidan tanlangan to'plam —
 * Madina/Sardor faqat Azure'da.
 */
export const DEFAULT_GEMINI_TTS_MODEL = 'gemini-3.8-flash-tts';
export const GEMINI_TTS_VOICES = [
  'Kore',
  'Puck',
  'Zephyr',
  'Charon',
  'Leda',
  'Sulafat',
] as const;
export type GeminiTtsVoice = (typeof GEMINI_TTS_VOICES)[number];
export const DEFAULT_GEMINI_TTS_VOICE: GeminiTtsVoice = 'Kore';

export function isGeminiTtsVoice(
  raw: string | null | undefined,
): raw is GeminiTtsVoice {
  return (GEMINI_TTS_VOICES as readonly string[]).includes(raw ?? '');
}

/** Bitta ishni bajaradigan model: qaysi provayder, kalit, model. */
export type AiEngine = {
  provider: SideTaskProvider;
  apiKey: string;
  model: string;
  /** Azure Speech region (`eastus`, `westeurope`…) — faqat `azure`. */
  region?: string;
};

/** Saqlangan tanlovni tekshiradi: noma'lum yoki ish qila olmaydigan → default. */
export function normalizeTaskChoice(
  task: AiSideTask,
  raw: string | null | undefined,
): AiTaskChoice {
  if (raw === 'off') return 'off';
  return (AI_TASK_PROVIDERS[task] as readonly string[]).includes(raw ?? '')
    ? (raw as SideTaskProvider)
    : task === 'tts'
      ? 'azure'
      : 'gemini';
}

/** Model nomi bo'sh bo'lsa ish uchun standart model. */
export function taskModel(
  task: AiSideTask,
  provider: SideTaskProvider,
  saved: string | null | undefined,
  /** Gemini ovoz — suhbat modeli; Azure TTS — ovoz nomi. */
  chatModel: string,
): string {
  const own = saved?.trim();
  if (own) return own;
  if (task === 'embed') return DEFAULT_EMBED_MODELS[provider] ?? chatModel;
  if (provider === 'azure') {
    return task === 'tts'
      ? DEFAULT_AZURE_TTS_VOICE
      : DEFAULT_AZURE_SPEECH_MODEL;
  }
  // Gemini TTS — suhbat modeli emas, audio chiqishli TTS modeli kerak.
  if (task === 'tts') return DEFAULT_GEMINI_TTS_MODEL;
  return chatModel;
}

/**
 * Platforma (Cleanet kaliti): tanlangan provayderning kaliti bo'lsa —
 * engine, bo'lmasa `null` (ish o'chiq). Jim zaxira yo'q.
 */
export function platformEngine(
  task: AiSideTask,
  choice: AiTaskChoice,
  savedModel: string | null | undefined,
  keys: Partial<Record<SideTaskProvider, string | null>>,
  chatModels: Partial<Record<LlmProvider, string>>,
  regions?: Partial<Record<SideTaskProvider, string | null>>,
): AiEngine | null {
  if (choice === 'off') return null;
  const apiKey = keys[choice]?.trim();
  if (!apiKey) return null;
  if (choice === 'azure' && !regions?.azure?.trim()) return null;
  const chatFallback =
    choice === 'azure' ? '' : (chatModels[choice as LlmProvider] ?? '');
  return {
    provider: choice,
    apiKey,
    model: taskModel(task, choice, savedModel, chatFallback),
    region: choice === 'azure' ? regions!.azure!.trim() : undefined,
  };
}

/**
 * Korxonaning O'Z kaliti: avval suhbat provayderi (ish qila olsa), keyin
 * korxona kiritgan boshqa kalitlar — Gemini, Azure, DeepInfra. Cleanet
 * kalitiga HECH QACHON o'tilmaydi.
 */
export function ownEngine(
  task: AiSideTask,
  chatProvider: LlmProvider,
  keys: Partial<Record<SideTaskProvider, string | null>>,
  chatModels: Partial<Record<LlmProvider, string>>,
  regions?: Partial<Record<SideTaskProvider, string | null>>,
): AiEngine | null {
  const capable = AI_TASK_PROVIDERS[task];
  const order: SideTaskProvider[] = [
    chatProvider,
    'gemini',
    'azure',
    'deepinfra',
  ];
  for (const provider of order) {
    if (!capable.includes(provider)) continue;
    const apiKey = keys[provider]?.trim();
    if (!apiKey) continue;
    if (provider === 'azure' && !regions?.azure?.trim()) continue;
    const chatFallback =
      provider === 'azure' ? '' : (chatModels[provider as LlmProvider] ?? '');
    return {
      provider,
      apiKey,
      model: taskModel(task, provider, null, chatFallback),
      region: provider === 'azure' ? regions!.azure!.trim() : undefined,
    };
  }
  return null;
}

/** Cleanet locale → Azure BCP-47 (STT / TTS). */
export function azureLocaleFromUi(locale?: string): string {
  const loc = (locale || 'uz-latn').toLowerCase();
  if (loc.startsWith('ru')) return 'ru-RU';
  if (loc.startsWith('en')) return 'en-US';
  return 'uz-UZ';
}
