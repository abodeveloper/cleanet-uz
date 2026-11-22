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

/**
 * Kabinet (Mini App) tillari — botdan kengroq: kirill (lotin matnidan
 * avtomatik o'giriladi) va inglizcha (`L` ning uchinchi argumenti). Bot
 * xabarlari hozircha faqat uz/ru — boshqa tilda bot o'zbekcha yozadi.
 */
export const APP_LOCALES = ['uz', 'ru', 'uz-cyrl', 'uz-new', 'en'] as const;
export type AppLocale = (typeof APP_LOCALES)[number];

export function isAppLocale(v: unknown): v is AppLocale {
  return typeof v === 'string' && (APP_LOCALES as readonly string[]).includes(v);
}

/** Kabinet tilining bot asosi: ruscha — ruscha, qolgani o'zbekcha matndan. */
export function baseLocaleOf(app: AppLocale): BotLocale {
  return app === 'ru' ? 'ru' : 'uz';
}

const localeAls = new AsyncLocalStorage<{ locale: BotLocale; view?: AppLocale }>();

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

/**
 * Kabinet tilida chizish: asosiy til bot tili (`baseLocaleOf`), inglizcha
 * bo'lsa `L(…, en)` uchinchi argumenti olinadi. Kirill — javobdan keyin
 * o'giriladi (`toCyrillic`), shu yerda emas.
 */
export function withAppLocale<T>(app: AppLocale, fn: () => T): T {
  return localeAls.run({ locale: baseLocaleOf(app), view: app }, fn);
}

/** Joriy ko'rinish tili (Kabinet) — bot kontekstida bot tili. */
export function getAppLocale(): AppLocale {
  const store = localeAls.getStore();
  return store?.view ?? store?.locale ?? 'uz';
}

/**
 * Joriy tildagi matn. Inglizcha (`en`) faqat Kabinet chizganda va berilgan
 * bo'lsa; berilmagan bo'lsa — o'zbekcha.
 */
export function L(uz: string, ru: string, en?: string): string {
  const store = localeAls.getStore();
  if (store?.view === 'en' && en !== undefined) return en;
  return store?.locale === 'ru' ? ru : uz;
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
