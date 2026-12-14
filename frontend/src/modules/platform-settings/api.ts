/** Eskiz moderatsiyasi uchun namuna (backend `SmsSample`). */
export interface SmsTemplateSample {
  kind: string;
  /** `on_way.delivery_due` — turning qaysi holati (ekrandagi nom). */
  variant?: string;
  text: string;
  vars?: { kind: string; value: string }[];
  note?: string;
}

/** Eskiz kabinetidagi holat (`GET /platform/sms/templates/eskiz`). */
export type EskizTemplateState =
  | 'moderation'
  | 'in_process'
  | 'approved'
  | 'rejected'
  | 'unknown';

export interface EskizTemplateStatus {
  configured: boolean;
  /** Eskiz javob bermadi — sababi. */
  error: string | null;
  items: {
    text: string;
    eskiz: { id: number | string; state: EskizTemplateState; raw: string } | null;
  }[];
  /** Eskiz'da bor, lekin bizning namunalarga mos kelmagan shablonlar soni. */
  others: number;
}

/** Korxonaning kod SMS matnlari (`GET /platform/sms/templates/companies`). */
export interface CompanyCodeTemplates {
  configured: boolean;
  error: string | null;
  companies: {
    id: string;
    name: string;
    /** SMS'da chiqadigan nom (qisqa nom yoki qirqilgan asosiy nom). */
    shown: string;
    approved: number;
    templates: (SmsTemplateSample & {
      eskiz: { id: number | string; state: EskizTemplateState; raw: string } | null;
    })[];
  }[];
}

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
  aiDailyUserLimit: number;
  /** Yangi ochilgan korxonada AI yoqiq turadimi. */
  aiEnabledForNew: boolean;
  aiMonthlyCompanyUsd: number;
  /** 1 mln token narxi ($); null — Claude uchun rasmiy jadval. */
  aiPriceInputPerM: number | null;
  aiPriceOutputPerM: number | null;
  /** Keshdan o‘qilgan kirish tokeni narxi; null — Claude rasmiy, boshqasi oddiy kirish. */
  aiPriceCachedInputPerM: number | null;
  /** Ovoz modeli narxi (1 mln token, $). */
  aiSpeechPriceInputPerM: number | null;
  aiSpeechPriceOutputPerM: number | null;
  /** Qidiruv (embedding) modeli narxi (1 mln kirish tokeni, $). */
  aiEmbedPriceInputPerM: number | null;
  /** TTS narxi (1 mln belgi, $). */
  aiTtsPriceInputPerM: number | null;
}

/** Side-task (qidiruv / STT / TTS) — LLM + Azure Speech. */
export type SideTaskProvider = LlmProvider | 'azure';

/** AI ishi uchun tanlov: provayder yoki o'chiq. */
export type AiTaskChoice = SideTaskProvider | 'off';

/** Bitta yordamchi ish (qidiruv / ovoz) holati — backend `aiTasksView`. */
export interface AiSideTaskView {
  provider: AiTaskChoice;
  /** Amaldagi model; o'chiq bo'lsa `null`. */
  model: string | null;
  /** Saqlangan model (bo'sh — standart). */
  savedModel: string | null;
  /** Tanlangan provayder kaliti bormi. */
  ready: boolean;
  /** Shu ishni qila oladigan provayderlar. */
  providers: SideTaskProvider[];
}

export interface AiTasksView {
  chat: { provider: LlmProvider; model: string; ready: boolean };
  embed: AiSideTaskView;
  speech: AiSideTaskView;
  tts: AiSideTaskView;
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
  /** Suhbat, qidiruv, ovoz — har biri o'z provayderi bilan. */
  aiTasks: AiTasksView;
  anthropicApiKeyConfigured: boolean;
  anthropicApiKeyHint: string | null;
  anthropicModel: string;
  usingAnthropicEnvFallback: boolean;
  deepinfraApiKeyConfigured: boolean;
  deepinfraApiKeyHint: string | null;
  deepinfraModel: string;
  usingDeepinfraEnvFallback: boolean;
  azureSpeechApiKeyConfigured: boolean;
  azureSpeechApiKeyHint: string | null;
  azureSpeechRegion: string | null;
  usingAzureSpeechEnvFallback: boolean;
  yandexGeocoderEnabled: boolean;
  yandexGeocoderApiKeyConfigured: boolean;
  yandexGeocoderApiKeyHint: string | null;
  usingYandexGeocoderEnvFallback: boolean;
  geocoderProvider: 'yandex' | 'nominatim';
  eskizEmail: string | null;
  eskizFrom: string;
  eskizConfigured: boolean;
  eskizPasswordHint: string | null;
  smsMonthlyCompanyLimit: number;
  /** SMS'ning umumiy o'chirgichi (o'chiq — hech qanday SMS ketmaydi). */
  smsEnabled?: boolean;
  /** Reklama SMS balansi qoidalari (eski serverda yo'q). */
  smsPromoMarkupPct?: number;
  smsTopupMin?: number;
  smsPromoGift?: number;
  smsPromoMonthlyMax?: number;
  smsServiceReserve?: number;
  smsTopupEnabled?: boolean;
  smsPromoPartPrice?: number;
  smsServicePartPrice?: number;
  /** Click komissiyasi, foiz; `null` — kiritilmagan (faqat SMS foydasi hisobi). */
  clickFeePct?: number | null;
  usingEskizEnvFallback: boolean;
  clickEnabled: boolean;
  clickConfigured: boolean;
  clickMerchantId: string | null;
  clickServiceId: string | null;
  clickMerchantUserId: string | null;
  clickSecretKeyHint: string | null;
  usingClickEnvFallback: boolean;
  clickWebhookUrl: string | null;
  metaAppId: string | null;
  metaLoginConfigId: string | null;
  metaAppSecretHint: string | null;
  metaConfigured: boolean;
  metaWebhookVerifyToken: string | null;
  metaWebhookUrl: string | null;
  metaRedirectUrl: string | null;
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
  smsMonthlyCompanyLimit?: number;
  smsEnabled?: boolean;
  smsPromoMarkupPct?: number;
  smsTopupMin?: number;
  smsPromoGift?: number;
  smsPromoMonthlyMax?: number;
  smsServiceReserve?: number;
  smsTopupEnabled?: boolean;
  smsPromoPartPrice?: number;
  smsServicePartPrice?: number;
  /** Click komissiyasi, foiz; `null` — kiritilmagan (faqat SMS foydasi hisobi). */
  clickFeePct?: number | null;
  clickEnabled?: boolean;
  clickMerchantId?: string;
  clickServiceId?: string;
  clickMerchantUserId?: string;
  clickSecretKey?: string;
  metaAppId?: string;
  metaAppSecret?: string;
  metaLoginConfigId?: string;
  metaRegenerateVerifyToken?: boolean;
  publicApiBaseUrl?: string;
  aiAssistantLogRetentionDays?: number;
  aiDailyUserLimit?: number;
  aiEnabledForNew?: boolean;
  aiMonthlyCompanyUsd?: number;
  aiPriceInputPerM?: number | null;
  aiPriceOutputPerM?: number | null;
  aiPriceCachedInputPerM?: number | null;
  aiSpeechPriceInputPerM?: number | null;
  aiSpeechPriceOutputPerM?: number | null;
  aiEmbedPriceInputPerM?: number | null;
  aiTtsPriceInputPerM?: number | null;
  aiEmbedProvider?: AiTaskChoice;
  aiEmbedModel?: string | null;
  aiSpeechProvider?: AiTaskChoice;
  aiSpeechModel?: string | null;
  aiTtsProvider?: AiTaskChoice;
  aiTtsModel?: string | null;
  azureSpeechApiKey?: string;
  azureSpeechRegion?: string | null;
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

/** Oxirgi Meta webhook chaqiruvlari (server xotirasida, faqat super admin). */
export interface MetaWebhookJournalEntry {
  at: string;
  outcome: 'ok' | 'bad_signature' | 'error';
  summary: string;
  stored: number;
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

  /** Matn ASL holida; `vars` — ekranda rang bilan ajratiladigan qismlar. */
  smsTemplates: () =>
    api
      .get<{ templates: SmsTemplateSample[] }>(
        '/platform/sms/templates',
      )
      .then((r) => r.data.templates),

  /** Namunani aynan ko'rinishida sinab yuborish (super admin o'z raqamiga). */
  testSmsTemplate: (phone: string, text: string, vars?: string[], company?: string) =>
    api
      .post<{ success: boolean; text: string }>('/platform/sms/templates/test', {
        phone,
        text,
        vars,
        company,
      })
      .then((r) => r.data),

  companyCodeTemplates: () =>
    api
      .get<CompanyCodeTemplates>('/platform/sms/templates/companies')
      .then((r) => r.data),

  /** Kod SMS matnini Eskiz moderatsiyasiga yuborish (izohsiz, API orqali). */
  submitCodeTemplate: (text: string) =>
    api
      .post<{ success: boolean }>('/platform/sms/templates/eskiz', { text })
      .then((r) => r.data),

  /** Eskiz'da hali yo'q kod matnlarining hammasi. */
  submitMissingCodeTemplates: () =>
    api
      .post<{ submitted: number; failed: { text: string; error: string }[] }>(
        '/platform/sms/templates/companies/eskiz',
      )
      .then((r) => r.data),

  eskizTemplateStatus: () =>
    api
      .get<EskizTemplateStatus>('/platform/sms/templates/eskiz')
      .then((r) => r.data),

  metaWebhookJournal: () =>
    api.get<MetaWebhookJournalEntry[]>('/meta/webhook/journal').then((r) => r.data),
};
