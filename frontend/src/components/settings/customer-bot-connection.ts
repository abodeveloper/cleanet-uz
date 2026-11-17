import type { BotStatus } from './customer-bot-sections';

export type CustomerBotCompanyInfo = {
  telegramCustomerBotEnabled?: boolean;
  telegramBotTokenConfigured?: boolean;
  telegramBotTokenHint?: string | null;
  telegramWebhookSecretConfigured?: boolean;
  telegramBotDeepLink?: string | null;
  telegramBotHealth?: {
    status:
      | 'disabled'
      | 'ok'
      | 'mismatch'
      | 'missing_url'
      | 'no_public_url'
      | 'error';
    detail: string | null;
    telegramUrl: string | null;
    lastErrorMessage: string | null;
  } | null;
  /** «Buyurtma va vaqt» dagi qisqa ko'rinish uchun (eski serverda yo'q). */
  workCalendar?: {
    workDays: number[];
    holidays: { date: string; name: string }[];
    configured: boolean;
  };
  workshopLocation?: { lat: number; lng: number } | null;
};

/** Bot holati va havolasi — bir joyda hisoblanadi (holat qatori ham, «Ulanish» ham). */
export function botConnection(info?: CustomerBotCompanyInfo | null) {
  const enabled = Boolean(info?.telegramCustomerBotEnabled);
  const health = info?.telegramBotHealth ?? null;
  const healthStatus = health?.status ?? 'disabled';
  // Faqat haqiqiy nosozlikda qizil — status `ok` bo'lsa eski Telegram
  // eslatmasi (502 va h.k.) e'tiborsiz.
  const webhookError =
    healthStatus === 'ok' || healthStatus === 'disabled'
      ? null
      : health?.lastErrorMessage?.trim() || null;
  const deepLink =
    info?.telegramBotDeepLink?.trim() || health?.telegramUrl?.trim() || null;
  const status: BotStatus =
    enabled && healthStatus === 'ok'
      ? 'ok'
      : webhookError || healthStatus === 'error'
        ? 'error'
        : enabled
          ? 'pending'
          : 'off';
  return { enabled, health, healthStatus, webhookError, deepLink, status };
}

