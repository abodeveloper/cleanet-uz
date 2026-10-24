import { api, type PaginatedResponse } from '@/api';
import type { AssistantActionProposal, AssistantActionResult } from './actions';

export interface AssistantTurn {
  role: 'user' | 'assistant';
  text: string;
}

/** Foydalanuvchi menyusidagi sahifa — AI faqat shu nomlarni ishlatadi. */
export interface AssistantPage {
  href: string;
  label: string;
}

export interface AskAssistantPayload {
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
  createdAt: string;
}

export interface AiAssistantLogStats {
  total: number;
  failed: number;
  successRate: number;
  topMessages: Array<{ message: string; count: number }>;
  byPage: Array<{ pagePath: string; count: number }>;
}

/**
 * AI so‘rovi uzoq davom etadi (tahlil bir necha qadamda ma'lumot oladi),
 * lekin cheksiz kutish spinnerda qotib qolmasin.
 */
const ASK_TIMEOUT_MS = 90_000;

export const aiAssistantApi = {
  ask: (data: AskAssistantPayload) =>
    api
      .post<AskAssistantResponse>('/ai/assistant/ask', data, {
        timeout: ASK_TIMEOUT_MS,
      })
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

  logStats: () =>
    api
      .get<AiAssistantLogStats>('/ai/assistant/logs/stats')
      .then((r) => r.data),
};
