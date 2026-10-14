import { AsyncLocalStorage } from 'async_hooks';

/**
 * Mijoz botining tili.
 *
 * Til har funksiyaga parametr bo'lib uzatilmaydi: bitta yangilanish
 * (update) yoki bitta bildirishnoma `withBotLocale` ichida chiziladi va
 * matn `L('o‘zbekcha', 'русский')` bilan yoziladi. Kontekst yo'q bo'lsa —
 * o'zbekcha (eski xatti-harakat; xodim boti ham shunda qoladi).
 *
 * Faqat MIJOZ matnlari tarjima qilinadi. Xodim boti o'zbekcha — xodim
 * interfeysi web'da ham shu tilda ishlaydi.
 */
export const BOT_LOCALES = ['uz', 'ru'] as const;
export type BotLocale = (typeof BOT_LOCALES)[number];

const localeAls = new AsyncLocalStorage<{ locale: BotLocale }>();

export function isBotLocale(v: unknown): v is BotLocale {
  return (
    typeof v === 'string' && (BOT_LOCALES as readonly string[]).includes(v)
  );
}

export function getBotLocale(): BotLocale {
  return localeAls.getStore()?.locale ?? 'uz';
}

export function withBotLocale<T>(locale: BotLocale, fn: () => T): T {
  return localeAls.run({ locale }, fn);
}

/** Joriy tildagi matn. */
export function L(uz: string, ru: string): string {
  return getBotLocale() === 'ru' ? ru : uz;
}

/** Ikkala tildagi matn — oldindan tayyorlab, keyin tanlanadigan joylar uchun. */
export type Localized = { uz: string; ru: string };

export function pick(
  text: Localized,
  locale: BotLocale = getBotLocale(),
): string {
  return text[locale];
}

/**
 * Telegram foydalanuvchisining ilova tili — birinchi tashrifda taklif
 * qilinadigan til. Rus/qozoq/qirg'iz va h.k. ruscha o'qiydi deb faraz
 * qilinmaydi: faqat aniq `ru` bo'lsa.
 */
export function localeFromTelegram(languageCode?: string | null): BotLocale {
  return languageCode?.toLowerCase().startsWith('ru') ? 'ru' : 'uz';
}
