import { api } from '@/api';

export interface PlatformAboutView {
  supportPhone: string | null;
  salesPhone: string | null;
  contactTelegram: string | null;
  contactTelegramChannel: string | null;
  contactEmail: string | null;
  contactInstagram: string | null;
  contactFacebook: string | null;
  contactWebsite: string | null;
  platformVersion: string | null;
}

export interface PlatformSubscriptionRules {
  subscriptionTrialDays: number;
  subscriptionWarnDays: number;
  subscriptionGraceDays: number;
  autoArchiveDays: number;
  purgeAfterDays: number;
  /** Platforma jurnali saqlash muddati (kun). 0 = cheksiz. */
  platformAuditRetentionDays: number;
  /** AI savollar jurnali saqlash muddati (kun). 0 = cheksiz. */
  aiAssistantLogRetentionDays: number;
  /** AI sarfi chegaralari; 0 = cheklanmagan. */
  aiDailyCompanyLimit: number;
  aiDailyUserLimit: number;
  aiMonthlyCompanyUsd: number;
  /** 1 mln token narxi ($); null — Claude uchun rasmiy jadval. */
  aiPriceInputPerM: number | null;
  aiPriceOutputPerM: number | null;
  /** Gemini (ovoz) narxi — asosiy provayder Gemini bo'lmaganda. */
  aiGeminiPriceInputPerM: number | null;
  aiGeminiPriceOutputPerM: number | null;
}

/** AI yordamchi provayderi (backend `LLM_PROVIDERS`). */
export type LlmProvider = 'gemini' | 'anthropic' | 'deepinfra';

export interface PlatformSettingsView extends PlatformSubscriptionRules {
  telegramBotUsername: string | null;
  telegramBotTokenConfigured: boolean;
  telegramBotTokenHint: string | null;
  telegramWebhookSecretConfigured: boolean;
  telegramWebhookSecretHint: string | null;
  usingEnvFallback: boolean;
  geminiApiKeyConfigured: boolean;
  geminiApiKeyHint: string | null;
  geminiModel: string;
  usingGeminiEnvFallback: boolean;
  llmProvider: LlmProvider;
  anthropicApiKeyConfigured: boolean;
  anthropicApiKeyHint: string | null;
  anthropicModel: string;
  usingAnthropicEnvFallback: boolean;
  deepinfraApiKeyConfigured: boolean;
  deepinfraApiKeyHint: string | null;
  deepinfraModel: string;
  usingDeepinfraEnvFallback: boolean;
  yandexGeocoderEnabled: boolean;
  yandexGeocoderApiKeyConfigured: boolean;
  yandexGeocoderApiKeyHint: string | null;
  usingYandexGeocoderEnvFallback: boolean;
  geocoderProvider: 'yandex' | 'nominatim';
  eskizEmail: string | null;
  eskizFrom: string;
  eskizConfigured: boolean;
  eskizPasswordHint: string | null;
  usingEskizEnvFallback: boolean;
  clickEnabled: boolean;
  clickConfigured: boolean;
  clickMerchantId: string | null;
  clickServiceId: string | null;
  clickMerchantUserId: string | null;
  clickSecretKeyHint: string | null;
  usingClickEnvFallback: boolean;
  clickWebhookUrl: string | null;
  publicApiBaseUrl: string | null;
  usingPublicApiEnvFallback: boolean;
  supportPhone: string | null;
  salesPhone: string | null;
  contactTelegram: string | null;
  contactTelegramChannel: string | null;
  contactEmail: string | null;
  contactInstagram: string | null;
  contactFacebook: string | null;
  contactWebsite: string | null;
  platformVersion: string | null;
  updatedAt: string;
}

export interface UpdatePlatformSettingsPayload {
  telegramBotToken?: string;
  telegramBotUsername?: string;
  telegramWebhookSecret?: string;
  geminiApiKey?: string;
  geminiModel?: string;
  llmProvider?: LlmProvider;
  anthropicApiKey?: string;
  anthropicModel?: string;
  deepinfraApiKey?: string;
  deepinfraModel?: string;
  yandexGeocoderApiKey?: string;
  yandexGeocoderEnabled?: boolean;
  eskizEmail?: string;
  eskizPassword?: string;
  eskizFrom?: string;
  clickEnabled?: boolean;
  clickMerchantId?: string;
  clickServiceId?: string;
  clickMerchantUserId?: string;
  clickSecretKey?: string;
  publicApiBaseUrl?: string;
  aiAssistantLogRetentionDays?: number;
  aiDailyCompanyLimit?: number;
  aiDailyUserLimit?: number;
  aiMonthlyCompanyUsd?: number;
  aiPriceInputPerM?: number | null;
  aiPriceOutputPerM?: number | null;
  aiGeminiPriceInputPerM?: number | null;
  aiGeminiPriceOutputPerM?: number | null;
  supportPhone?: string;
  salesPhone?: string;
  contactTelegram?: string;
  contactTelegramChannel?: string;
  contactEmail?: string;
  contactInstagram?: string;
  contactFacebook?: string;
  contactWebsite?: string;
  platformVersion?: string;
}

export interface PlatformTelegramStatus {
  tokenConfigured: boolean;
  botUsername: string | null;
  webhookSecretConfigured: boolean;
  bot: { username?: string; first_name?: string } | null;
  webhook: {
    url: string | null;
    pendingUpdateCount: number;
    lastErrorDate: string | null;
    lastErrorMessage: string | null;
    hasCustomCertificate: boolean;
  } | null;
}

export const platformSettingsApi = {
  get: () =>
    api.get<PlatformSettingsView>('/platform/settings').then((r) => r.data),

  getAbout: () =>
    api.get<PlatformAboutView>('/platform/about').then((r) => r.data),

  update: (data: UpdatePlatformSettingsPayload) =>
    api
      .patch<PlatformSettingsView>('/platform/settings', data)
      .then((r) => r.data),

  telegramStatus: () =>
    api
      .get<PlatformTelegramStatus>('/platform/telegram/status')
      .then((r) => r.data),

  syncCommands: () =>
    api
      .post<{ success: boolean; message: string }>(
        '/platform/telegram/sync-commands',
      )
      .then((r) => r.data),

  syncWebhook: () =>
    api
      .post<{ success: boolean; message: string; url: string }>(
        '/platform/telegram/sync-webhook',
      )
      .then((r) => r.data),

  sendTest: () =>
    api
      .post<{ success: boolean; message: string }>('/platform/telegram/test')
      .then((r) => r.data),

  sendSmsTest: (phone: string) =>
    api
      .post<{ success: boolean; message: string; text: string }>(
        '/platform/sms/test',
        { phone },
      )
      .then((r) => r.data),
};
