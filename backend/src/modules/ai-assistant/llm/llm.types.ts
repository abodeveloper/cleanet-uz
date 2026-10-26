/**
 * AI provayderidan MUSTAQIL shartnoma. Yordamchi kodi (reja, amal, javob)
 * faqat shu turlarni biladi — Gemini yoki Claude ekanini `LlmClient` hal
 * qiladi. Provayder super admin sozlamasidan tanlanadi.
 */
export const LLM_PROVIDERS = ['gemini', 'anthropic'] as const;
export type LlmProvider = (typeof LLM_PROVIDERS)[number];

/** Claude tanlanganda model nomi bo'sh bo'lsa. */
export const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-5-5';

export type LlmTurn = {
  role: 'user' | 'assistant';
  text: string;
};

export type LlmConfig = {
  provider: LlmProvider;
  apiKey: string;
  model: string;
  /**
   * Semantik qidiruv (embedding) va ovozni matnga aylantirish — faqat
   * Gemini'da bor (Claude'da embedding API yo'q). Claude tanlanganda ham
   * Gemini kaliti bo'lsa ishlatiladi, bo'lmasa qidiruv leksikka tushadi.
   */
  geminiKey: string | null;
  geminiModel: string;
};

export type LlmUsage = {
  inputTokens: number;
  outputTokens: number;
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
