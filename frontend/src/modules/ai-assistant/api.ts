import { api, type PaginatedResponse } from '@/api';
import type { AssistantActionProposal, AssistantActionResult } from './actions';

export interface AssistantTurn {
  role: 'user' | 'assistant';
  text: string;
  /** Javobda tilga olinganlar (havola nomlari) — davom savoli uchun. */
  refs?: string[];
  /** Javobdagi tasdiq kartalari: bosildimi, nima bo'ldi. */
  cards?: Array<{ state: 'pending' | 'done' | 'cancelled' | 'failed'; text?: string }>;
}

/** Foydalanuvchi menyusidagi sahifa — AI faqat shu nomlarni ishlatadi. */
export interface AssistantPage {
  href: string;
  label: string;
}

export interface AskAssistantPayload {
  /** Mijoz vizual blokni chiza oladi (faqat web stream). */
  richUi?: boolean;
  message: string;
  pagePath?: string;
  locale?: string;
  history?: AssistantTurn[];
  pages?: AssistantPage[];
}

export interface AskAssistantResponse {
  answer: string;
  model: string;
  sources: string[];
  dataTools?: string[];
  links?: Array<{
    href: string;
    label: string;
    kind: 'order' | 'customer' | 'page';
  }>;
  triedModels?: string[];
  /** AI taklif qilgan amallar — tasdiq kartasi; bosilmaguncha bajarilmaydi. */
  actions?: AssistantActionProposal[];
  /** Javob keshdan olindi (qo‘llanma savoli, Gemini ga chiqilmadi). */
  cached?: boolean;
  /** Javob ostidagi taklif savollar. */
  suggestions?: string[];
  /** Jurnal yozuvi — 👍/👎 uchun. */
  logId?: string | null;
  /** Javob ostidagi grafik — tool ma'lumotidan (ko'pi bilan 2). */
  charts?: AssistantChart[];
  /** Vizual blok (OpenUI Lang) — server tekshirgan; `uiAt` — matndagi joyi. */
  ui?: string;
  uiAt?: number;
}

/** Server `assistant-charts.ts` bilan bir shakl. */
export interface AssistantChart {
  kind: 'line' | 'bar';
  title: string;
  unit: 'som' | 'count';
  points: Array<{ label: string; value: number }>;
}

export interface TestAssistantResponse {
  success: boolean;
  model: string;
  answer: string;
  configuredModel?: string;
  triedModels?: string[];
  availableModels?: string[];
}

export interface AiAssistantLogRow {
  id: string;
  companyId: string | null;
  companyName: string | null;
  userId: string | null;
  userName: string | null;
  userRole: string | null;
  pagePath: string | null;
  locale: string | null;
  message: string;
  success: boolean;
  model: string | null;
  latencyMs: number | null;
  sources: string[] | null;
  /** Jonli ma'lumotli javob korxona sirini saqlash uchun berilmaydi. */
  answer: string | null;
  answerHidden: boolean;
  retrievalMode: string | null;
  errorMessage: string | null;
  /** Xodim bahosi: 1 — 👍, -1 — 👎, `null` — baholanmagan. */
  feedback: 1 | -1 | null;
  /** 👎 izohi (shaxsiy ma'lumotdan tozalangan). */
  feedbackNote: string | null;
  createdAt: string;
}

export type AiUsageChannel = 'staff' | 'bot' | 'system';

/** Korxona bo'yicha oylik AI sarfi (super admin). */
export interface AiUsageMonth {
  month: string;
  today: string;
  rows: Array<{
    companyId: string;
    companyName: string;
    questions: number;
    todayQuestions: number;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    ownKey: boolean;
    /** Amaldagi oylik $ (korxonaga alohida → tarif); `null` — umumiy. */
    monthlyUsd?: number | null;
    /** Xodimlar · mijoz boti va Instagram · haftalik xulosa (savol emas). */
    channels: Record<AiUsageChannel, { questions: number; costUsd: number }>;
  }>;
}

export interface AiAssistantLogStats {
  total: number;
  failed: number;
  /** Jurnaldagi 👎 qo'yilgan javoblar. */
  disliked: number;
  successRate: number;
  topMessages: Array<{ message: string; count: number }>;
  byPage: Array<{ pagePath: string; count: number }>;
}

/**
 * AI so‘rovi uzoq davom etadi (tahlil bir necha qadamda ma'lumot oladi),
 * lekin cheksiz kutish spinnerda qotib qolmasin.
 */
const ASK_TIMEOUT_MS = 90_000;

export interface TranscribeResponse {
  text: string;
  model: string;
}

export const aiAssistantApi = {
  ask: (data: AskAssistantPayload) =>
    api
      .post<AskAssistantResponse>('/ai/assistant/ask', data, {
        timeout: ASK_TIMEOUT_MS,
      })
      .then((r) => r.data),

  /** Ovoz → matn. FormData: `audio` + ixtiyoriy `locale`. */
  transcribe: (blob: Blob, locale?: string) => {
    const form = new FormData();
    const ext = blob.type.includes('mp4')
      ? 'm4a'
      : blob.type.includes('ogg')
        ? 'ogg'
        : blob.type.includes('wav')
          ? 'wav'
          : 'webm';
    form.append('audio', blob, `voice.${ext}`);
    if (locale) form.append('locale', locale);
    return api
      .post<TranscribeResponse>('/ai/assistant/transcribe', form, {
        timeout: 45_000,
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },

  /** TTS yoqiqmi va ovozlar ro‘yxati. */
  voiceOptions: () =>
    api
      .get<{
        ttsReady: boolean;
        speechReady: boolean;
        voices: string[];
        defaultVoice: string;
      }>('/ai/assistant/voice-options')
      .then((r) => r.data),

  /** Matn → ovoz (mp3 blob). */
  speak: (text: string, locale?: string, voice?: string) =>
    api
      .post<Blob>(
        '/ai/assistant/speak',
        { text, locale, voice },
        { timeout: 60_000, responseType: 'blob' },
      )
      .then((r) => r.data),

  /** Javobga baho: 1 — foydali, -1 — foydasiz (faqat o'z savoli). */
  feedback: (logId: string, rating: 1 | -1, note?: string) =>
    api
      .post<{ ok: boolean }>('/ai/assistant/feedback', { logId, rating, note })
      .then((r) => r.data),

  confirmAction: (token: string) =>
    api
      .post<AssistantActionResult>('/ai/assistant/actions/confirm', { token })
      .then((r) => r.data),

  test: () =>
    api
      .post<TestAssistantResponse>('/ai/assistant/test', undefined, {
        timeout: ASK_TIMEOUT_MS,
      })
      .then((r) => r.data),

  logs: (params?: Record<string, string | number | undefined>) =>
    api
      .get<PaginatedResponse<AiAssistantLogRow>>('/ai/assistant/logs', {
        params,
      })
      .then((r) => r.data),

  usage: (month?: string) =>
    api
      .get<AiUsageMonth>('/ai/assistant/usage', { params: { month } })
      .then((r) => r.data),

  logStats: () =>
    api
      .get<AiAssistantLogStats>('/ai/assistant/logs/stats')
      .then((r) => r.data),
};
