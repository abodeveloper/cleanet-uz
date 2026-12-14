import { api } from '@/api';
import type { LlmProvider } from '@/modules/platform-settings';

export type AiKeySource = 'platform' | 'own';

export interface CompanyAiSettings {
  keySource: AiKeySource;
  llmProvider: LlmProvider;
  geminiApiKeyConfigured: boolean;
  geminiApiKeyHint: string | null;
  geminiModel: string;
  anthropicApiKeyConfigured: boolean;
  anthropicApiKeyHint: string | null;
  anthropicModel: string | null;
  deepinfraApiKeyConfigured: boolean;
  deepinfraApiKeyHint: string | null;
  deepinfraModel: string;
  azureSpeechApiKeyConfigured: boolean;
  azureSpeechApiKeyHint: string | null;
  azureSpeechRegion: string | null;
  ownReady: boolean;
  platformReady: boolean;
  /** O‘z kalitida qidiruv / STT / TTS (`null` — o‘chiq). */
  ownTasks: {
    embed: string | null;
    speech: string | null;
    tts: string | null;
  };
  /** AI orqali pul amallari (xarajat, qarz to'lovi, to'lov havolasi). */
  moneyActions: boolean;
}

export type UpdateCompanyAiSettingsPayload = {
  keySource?: AiKeySource;
  moneyActions?: boolean;
  llmProvider?: LlmProvider;
  geminiApiKey?: string;
  geminiModel?: string;
  anthropicApiKey?: string;
  anthropicModel?: string;
  deepinfraApiKey?: string;
  deepinfraModel?: string;
  azureSpeechApiKey?: string;
  azureSpeechRegion?: string | null;
  clearGeminiApiKey?: boolean;
  clearAnthropicApiKey?: boolean;
  clearDeepinfraApiKey?: boolean;
  clearAzureSpeechApiKey?: boolean;
};

export type AiRoleLimit = {
  role: string;
  /** 0 — shu rolga AI yo‘q. */
  limit: number;
  /** AMALDA ishlaydigani — Cleanet maksimumidan oshmaydi. */
  effective: number | null;
  defaultLimit: number;
};

export interface CompanyAiUsage {
  month: string;
  enabled: boolean;
  ownKey: boolean;
  /** Oylik hisobning ishlatilgan ulushi; hisob yo‘q / narx noma’lum — `null`. */
  budgetUsedPct: number | null;
  monthQuestions: number;
  todayQuestions: number;
  /** Bir kishiga kunlik maksimum (platforma), 0 — cheklanmagan. */
  personCeiling: number;
  people: Array<{
    userId: string;
    name: string | null;
    role: string | null;
    todayQuestions: number;
    monthQuestions: number;
    dailyLimit: number | null;
  }>;
  systemCalls: boolean;
  /** Mijoz botidagi AI savollari — xodimlardan alohida (eski serverda yo'q). */
  customerBot?: { todayQuestions: number; monthQuestions: number };
}

export type TestCompanyAiKeyPayload = {
  llmProvider: LlmProvider;
  /** Bo‘sh — saqlangan kalit. */
  apiKey?: string;
  model?: string;
};

export type TestCompanyAiKeyResult = {
  provider: LlmProvider;
  model: string;
  answer: string;
};

/** Mijoz botidagi AI savoli va natijasi (rahbar sababni ko'radi). */
export interface CustomerBotAiRecentRow {
  id: string;
  question: string;
  answer: string | null;
  outcome: 'answered' | 'rejected' | 'failed' | 'limit' | 'skipped';
  /** Javob bo'lmagani sababi: `model: …`, `numbers: …`, `config: …`. */
  detail: string | null;
  createdAt: string;
}

/** AI o'rganish taklifi — rahbar tasdiqlasa savol-javobga qo'shiladi. */
export interface CustomerBotAiSuggestion {
  id: string;
  question: string;
  /** Bo'sh — operator ham javob bermagan, rahbar o'zi yozadi. */
  answer: string;
  examples: { question: string; answer: string | null }[];
  hits: number;
  createdAt: string;
}

export type CustomerBotAiLearnResult =
  | { status: 'created'; count: number }
  | { status: 'nothing' | 'too_many_pending' | 'ai_off' | 'cooldown' };

export const companyAiApi = {
  customerBotSuggestions: () =>
    api
      .get<CustomerBotAiSuggestion[]>('/customer-bot-ai/suggestions')
      .then((r) => r.data),
  refreshCustomerBotSuggestions: () =>
    api
      .post<CustomerBotAiLearnResult>('/customer-bot-ai/suggestions/refresh')
      .then((r) => r.data),
  approveCustomerBotSuggestion: (
    id: string,
    data: { question: string; answer: string },
  ) =>
    api
      .post<{ faq: { q: string; a: string }[] }>(
        `/customer-bot-ai/suggestions/${id}/approve`,
        data,
      )
      .then((r) => r.data),
  rejectCustomerBotSuggestion: (id: string) =>
    api
      .post<{ ok: true }>(`/customer-bot-ai/suggestions/${id}/reject`)
      .then((r) => r.data),
  customerBotRecent: () =>
    api
      .get<CustomerBotAiRecentRow[]>('/customer-bot-ai/recent')
      .then((r) => r.data),
  testKey: (data: TestCompanyAiKeyPayload) =>
    api
      .post<TestCompanyAiKeyResult>('/company-ai/settings/test', data)
      .then((r) => r.data),
  getSettings: () =>
    api.get<CompanyAiSettings>('/company-ai/settings').then((r) => r.data),
  updateSettings: (data: UpdateCompanyAiSettingsPayload) =>
    api
      .patch<CompanyAiSettings>('/company-ai/settings', data)
      .then((r) => r.data),
  getRoleLimits: () =>
    api
      .get<{ ceiling: number; roles: AiRoleLimit[] }>('/company-ai/limits')
      .then((r) => r.data),
  updateRoleLimits: (limits: Record<string, number>) =>
    api
      .put<{ ceiling: number; roles: AiRoleLimit[] }>('/company-ai/limits', { limits })
      .then((r) => r.data),
  getUsage: () =>
    api
      .get<CompanyAiUsage>('/ai/assistant/usage/company')
      .then((r) => r.data),
};
