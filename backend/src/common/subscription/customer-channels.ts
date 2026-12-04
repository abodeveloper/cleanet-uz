import { SubscriptionAccessMode } from '../enums';

/**
 * Mijoz kanallari (Telegram mijoz boti, Kabinet, Instagram, mijoz SMS'i,
 * AI) obuna holatiga qanday bo'ysunadi — YAGONA qoida.
 *
 * Bu yo'llarda xodim sessiyasi yo'q, shuning uchun `CompanySubscriptionGuard`
 * ularni ko'rmaydi: guard faqat xodimning HTTP so'rovini to'xtatadi. Ilgari
 * muddati tugagan, to'xtatilgan va hatto arxivlangan korxonaning boti buyurtma
 * olar, AI esa platforma pulini sarflab javob berardi.
 *
 * Xodim rejimining aynan oynasi:
 * - `FULL` — hammasi ochiq.
 * - `READ_ONLY` (muddat tugagan, to'xtatilgan): BOSHLANGAN ish davom etadi —
 *   mijoz buyurtmasini ko'radi, xizmat SMS'i ketadi (guard izohi: «obuna
 *   tugagani sexdagi jarayonni to'xtatmasligi kerak»). YANGI ish yo'q: yangi
 *   buyurtma so'rovi (xodim uni qabul qila olmaydi — yozuv yopiq), AI javobi va
 *   promo SMS (pul ketadi).
 * - `BLOCKED` (arxiv, bekor qilingan): mijoz kanallari butunlay jim.
 *
 * Rad etilgan: obuna tugaganda bayroqlarni (`customer_sms_enabled`, bot AI)
 * YOZIB o'chirish — tiklashda rahbarning tanlovi yo'qolardi; holat
 * hisoblanadi, yozilmaydi.
 */
export interface CustomerChannelAccess {
  /** Mijozga umuman xizmat ko'rsatiladimi (bot javobi, Kabinet, xizmat SMS). */
  serve: boolean;
  /** Yangi ish: buyurtma so'rovi, AI javobi, promo SMS. */
  newWork: boolean;
}

export function customerChannelAccess(
  mode: SubscriptionAccessMode,
): CustomerChannelAccess {
  return {
    serve: mode !== SubscriptionAccessMode.BLOCKED,
    newWork: mode === SubscriptionAccessMode.FULL,
  };
}

export const CUSTOMER_CHANNELS_OPEN: CustomerChannelAccess = {
  serve: true,
  newWork: true,
};

export const CUSTOMER_CHANNELS_CLOSED: CustomerChannelAccess = {
  serve: false,
  newWork: false,
};

/**
 * Mijoz boti / Kabinet sozlamasini obuna bilan birlashtiradi: yangi ish yopiq
 * bo'lsa «buyurtma» va AI o'chiq ko'rinadi. Rahbarning saqlangan tanlovi
 * o'zgarmaydi — faqat shu so'rov uchun hisoblanadi.
 */
export function withCustomerChannels<
  T extends { ordering: boolean; ai: { enabled: boolean } },
>(settings: T, access: CustomerChannelAccess): T {
  if (access.newWork) return settings;
  return {
    ...settings,
    ordering: false,
    ai: { ...settings.ai, enabled: false },
  };
}
