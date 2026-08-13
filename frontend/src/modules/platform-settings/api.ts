import { api } from '@/api';

export interface PlatformSettingsView {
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
  updatedAt: string;
}

export interface UpdatePlatformSettingsPayload {
  telegramBotToken?: string;
  telegramBotUsername?: string;
  telegramWebhookSecret?: string;
  geminiApiKey?: string;
  geminiModel?: string;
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

  sendTest: () =>
    api
      .post<{ success: boolean; message: string }>('/platform/telegram/test')
      .then((r) => r.data),
};
