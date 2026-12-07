/**
 * Eskiz hisobi (barcha korxonalarga bitta) uchun darhol signal — super adminga.
 * Hodisa: modullar aylanasi (`NotificationsModule` → `SmsModule` →
 * `SmsBalanceModule`) tufayli balans va xabarnoma servislari ogohlantirish
 * servisini to'g'ridan-to'g'ri chaqira olmaydi (`SmsAlertsService` tinglaydi).
 */

/** Korxona SMS balansiga pul tushdi (Click yoki qo'lda). */
export const SMS_TOPUP_PAID_EVENT = 'sms.topup.paid';
export type SmsTopupPaidEvent = {
  topupId: string;
  companyId: string;
  amount: number;
};

/** SMS xabarnoma Eskiz hisobida pul yetmagani uchun boshlanmadi (`eskiz_low`). */
export const PROMO_ESKIZ_LOW_EVENT = 'sms.promo.eskiz_low';
export type PromoEskizLowEvent = {
  campaignId: string;
  companyId: string;
  /** Shu xabarnomaning Eskiz narxi (ustamasiz). */
  eskizCost: number;
  /** `null` — Eskiz balansini bilib bo'lmadi. */
  eskizBalance: number | null;
};

/**
 * Rejalashtirilgan SMS xabarnoma boshlanish paytida to'xtadi (balans, Eskiz,
 * rozilar qolmadi va h.k.) — yuborish huquqi borlarga xabar
 * (`SmsAlertsService.onPromoStopped`). Aks holda kechga qo'yilgan aksiya jim
 * bekor bo'lardi va buni faqat ro'yxatga kirgan odam ko'rardi.
 */
export const PROMO_STOPPED_EVENT = 'sms.promo.stopped';
export type PromoStoppedEvent = {
  campaignId: string;
  companyId: string;
  /** `promo_sms_campaigns.error` kodi (`balance`, `eskiz_low`, …). */
  reason: string;
};
