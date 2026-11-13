import type { LlmProvider } from './llm.types';

/**
 * AI yordamchi UCH xil ish qiladi va har biriga boshqa turdagi model kerak:
 *  - `chat`   — savolga javob (reja, amal, javob);
 *  - `embed`  — qidiruv: bilim bazasidan mos bo'limni topish (embedding);
 *  - `speech` — ovozni matnga aylantirish.
 *
 * Hamma provayder hamma ishni qila olmaydi: Claude'da embedding ham, audio
 * kirish ham yo'q. Ilgari bu kodda yashirin qoida edi («qidiruv va ovoz —
 * doim Gemini») va super admin uni ko'rmasdi. Endi har ish uchun provayder
 * ochiq tanlanadi (Dify «Default Models», Open WebUI Audio/Documents naqshi),
 * kalit yo'q bo'lsa ish O'CHIQ va sababi aytiladi — boshqa kalitga jim
 * o'tilmaydi (pul kimning kalitidan ketsa, hisob o'shaniki).
 *
 * Ovozda DeepInfra ATAYLAB yo'q: uning Whisper xizmati faqat mp3/wav
 * qabul qiladi, brauzer esa webm yozadi — avval formatni o'girish kerak.
 */
export const AI_TASKS = ['chat', 'embed', 'speech'] as const;
export type AiTask = (typeof AI_TASKS)[number];

/** Yordamchi ishlari (suhbatdan tashqari) — sozlamada tanlanadi. */
export type AiSideTask = Exclude<AiTask, 'chat'>;

export const AI_TASK_PROVIDERS: Record<AiSideTask, readonly LlmProvider[]> = {
  embed: ['gemini', 'deepinfra'],
  speech: ['gemini'],
};

/** Provayder tanlovi yoki ish o'chiq. */
export type AiTaskChoice = LlmProvider | 'off';

export const DEFAULT_EMBED_MODELS: Partial<Record<LlmProvider, string>> = {
  gemini: 'gemini-embedding-001',
  deepinfra: 'Qwen/Qwen3-Embedding-8B',
};

/** Bitta ishni bajaradigan model: qaysi provayder, kalit, model. */
export type AiEngine = {
  provider: LlmProvider;
  apiKey: string;
  model: string;
};

/** Saqlangan tanlovni tekshiradi: noma'lum yoki ish qila olmaydigan → default. */
export function normalizeTaskChoice(
  task: AiSideTask,
  raw: string | null | undefined,
): AiTaskChoice {
  if (raw === 'off') return 'off';
  return (AI_TASK_PROVIDERS[task] as readonly string[]).includes(raw ?? '')
    ? (raw as LlmProvider)
    : 'gemini';
}

/** Model nomi bo'sh bo'lsa ish uchun standart model. */
export function taskModel(
  task: AiSideTask,
  provider: LlmProvider,
  saved: string | null | undefined,
  /** Ovoz uchun — provayderning suhbat modeli (Gemini audio qabul qiladi). */
  chatModel: string,
): string {
  const own = saved?.trim();
  if (own) return own;
  if (task === 'embed') return DEFAULT_EMBED_MODELS[provider] ?? chatModel;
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
  keys: Partial<Record<LlmProvider, string | null>>,
  chatModels: Partial<Record<LlmProvider, string>>,
): AiEngine | null {
  if (choice === 'off') return null;
  const apiKey = keys[choice]?.trim();
  if (!apiKey) return null;
  return {
    provider: choice,
    apiKey,
    model: taskModel(task, choice, savedModel, chatModels[choice] ?? ''),
  };
}

/**
 * Korxonaning O'Z kaliti: avval suhbat provayderi (ish qila olsa), keyin
 * korxona kiritgan boshqa kalitlar — Gemini, DeepInfra. Cleanet kalitiga
 * HECH QACHON o'tilmaydi: aks holda o'z kalitli korxona sarfi Cleanet
 * hisobidan chegarasiz ketardi (o'z kalitida oylik $ ishlamaydi).
 */
export function ownEngine(
  task: AiSideTask,
  chatProvider: LlmProvider,
  keys: Partial<Record<LlmProvider, string | null>>,
  chatModels: Partial<Record<LlmProvider, string>>,
): AiEngine | null {
  const capable = AI_TASK_PROVIDERS[task];
  const order = [chatProvider, 'gemini', 'deepinfra'] as LlmProvider[];
  for (const provider of order) {
    if (!capable.includes(provider)) continue;
    const apiKey = keys[provider]?.trim();
    if (!apiKey) continue;
    return {
      provider,
      apiKey,
      model: taskModel(task, provider, null, chatModels[provider] ?? ''),
    };
  }
  return null;
}
