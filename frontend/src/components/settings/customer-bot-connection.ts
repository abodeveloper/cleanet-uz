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

/** Rahbar nima qilishi kerakligi bo'yicha — Telegram'ning xom xatosi ko'rsatilmaydi. */
export type BotProblem = 'unlinked' | 'unreachable' | 'support';

/** Bot holati va havolasi — bir joyda hisoblanadi (holat qatori ham, «Ulanish» ham). */
export function botConnection(info?: CustomerBotCompanyInfo | null): {
  status: BotStatus;
  problem: BotProblem | null;
  deepLink: string | null;
} {
  const enabled = Boolean(info?.telegramCustomerBotEnabled);
  const health = info?.telegramBotHealth?.status;
  const deepLink = info?.telegramBotDeepLink?.trim() || null;
  if (!enabled) return { status: 'off', problem: null, deepLink };
  if (health === 'ok') return { status: 'ok', problem: null, deepLink };
  // «Ulanmoqda» holati YO'Q: ulanish saqlashda darhol yoziladi, shuning uchun
  // `ok` bo'lmagan har qanday javob — ishlamayotgan bot.
  const problem: BotProblem =
    health === 'no_public_url'
      ? 'support'
      : health === 'mismatch' || health === 'missing_url'
        ? 'unlinked'
        : 'unreachable';
  return { status: 'error', problem, deepLink };
}
