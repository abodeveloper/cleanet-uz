/**
 * AI provayderidan MUSTAQIL shartnoma. Yordamchi kodi (reja, amal, javob)
 * faqat shu turlarni biladi — Gemini yoki Claude ekanini `LlmClient` hal
 * qiladi. Provayder super admin sozlamasidan tanlanadi.
 */
import type { AiEngine } from './ai-tasks';

export const LLM_PROVIDERS = ['gemini', 'anthropic', 'deepinfra'] as const;
export type LlmProvider = (typeof LLM_PROVIDERS)[number];

/** Claude tanlanganda model nomi bo'sh bo'lsa. */
export const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-5-5';

/**
 * DeepInfra default — DeepSeek Flash (o‘zbekcha + arzon).
 * Boshqa model (Qwen, Llama…) sozlamada erkin yoziladi; kod o‘zgarmaydi.
 */
export const DEFAULT_DEEPINFRA_MODEL = 'deepseek-ai/DeepSeek-V4-Flash';

export type LlmTurn = {
  role: 'user' | 'assistant';
  text: string;
};

export type LlmConfig = {
  provider: LlmProvider;
  apiKey: string;
  model: string;
  /**
   * Qidiruv (embedding), STT va TTS — ALOHIDA ishlar, o'z provayderi va
   * kaliti bilan (`ai-tasks.ts`). `null` — ish o'chiq. Suhbat Claude
   * bo'lsa ham bular boshqa provayderda bo'lishi odatiy (Claude'da
   * embedding/audio yo'q; Azure faqat speech/tts).
   */
  embed: AiEngine | null;
  speech: AiEngine | null;
  tts: AiEngine | null;
  /** Jonli ovozli suhbat — faqat Gemini kaliti bilan; yo'q bo'lsa o'chiq. */
  talk?: { apiKey: string } | null;
  /**
   * `platform` — Cleanet kaliti; `own` — korxona o‘z kaliti.
   * Oylik $ chegarasi faqat platformada; o‘z kalitida o‘chiriladi.
   */
  keySource: 'platform' | 'own';
};

export type LlmUsage = {
  /** JAMI kirish tokenlari — keshdan o'qilgani va keshga yozilgani ham. */
  inputTokens: number;
  outputTokens: number;
  /**
   * `inputTokens` ichidan provayder KESHIDAN o'qilgani — arzonroq narx
   * (Claude: kirishning 10%; Gemini, DeepInfra — model narxida).
   */
  cachedInputTokens?: number;
  /** `inputTokens` ichidan keshga YOZILGANI — Claude'da qimmatroq (×1,25). */
  cacheWriteTokens?: number;
};

export type LlmGenerateInput = {
  llm: LlmConfig;
  systemInstruction: string;
  userText: string;
  history?: LlmTurn[];
  /**
   * JSON javob shakli. Gemini `responseSchema` uslubida (OBJECT/STRING …) —
   * Claude uchun JSON Schema'ga avtomatik o'giriladi.
   */
  responseSchema?: Record<string, unknown>;
  maxOutputTokens?: number;
  /**
   * JSON chaqiruvida bitta urinishni kutish (ms). Bo'sh — provayder
   * standarti (Gemini 12 s). Uzun o'zbekcha javob (mijoz boti) o'ylovchi
   * modelda 12 s ga sig'masdi va har savol «Vaqt tugadi» bilan yiqilardi.
   */
  timeoutMs?: number;
  /**
   * Gemini JSON: 3 ta modeldan keyin ham shu vaqt (ms) ichida keyingi
   * modellar sinaladi (kvota model bo'yicha). Bo'sh — faqat 3 ta.
   */
  loopBudgetMs?: number;
  /** Gemini 3: kam «o'ylash» — oddiy savol-javobda tezroq va arzonroq. */
  lowThinking?: boolean;
  /**
   * Faqat `generateText`: javob matni tayyor bo'lishini kutmay bo'lak-bo'lak
   * beriladi (chat oynasi). Natija baribir to'liq qaytadi — u asosiy.
   */
  stream?: LlmTextStream;
};

/**
 * Javob matnining oqimi. `onReset` — oldin berilgan bo'laklar BEKOR: bitta
 * model yarim yo'lda yiqilib, keyingisi qaytadan yozyapti (Gemini model
 * zaxirasi). Claude'ning server zaxirasi qisman matnni SAQLAB davom etadi —
 * u yerda reset yo'q.
 */
export type LlmTextStream = {
  onText: (delta: string) => void;
  onReset: () => void;
};

export type LlmTextResult = {
  text: string;
  provider: LlmProvider;
  model: string;
  tried: string[];
  usage: LlmUsage | null;
};

export type LlmJsonResult = {
  data: unknown;
  provider: LlmProvider;
  model: string;
  tried: string[];
  usage: LlmUsage | null;
};
