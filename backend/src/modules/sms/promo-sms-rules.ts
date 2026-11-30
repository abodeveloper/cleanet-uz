/**
 * Aksiya/yangilik (reklama) SMS'iga rozilik — qoida BITTA joyda.
 *
 * Eskiz shartnomasi (2.2, 4.1.8): reklama faqat rozi bo'lgan abonentga.
 * Buyurtma berish rozilik EMAS — rozilik alohida so'raladi va kim, qachon,
 * qayerdan berilgani saqlanadi. «SMS yubormaslik» (`sms_opt_out`) har doim
 * ustun: voz kechgan odamga hech qanday SMS ketmaydi.
 *
 * Reklama SMS'ini yuboradigan har yangi yo'l SHU funksiyani chaqiradi.
 */
/**
 * Qayerdan: `kabinet` — mijoz Kabinetda o'zi (Profil yoki buyurtma formasi);
 * `bot` — botda yuqori bahodan keyingi savolga «Ha»; `staff` — xodim mijoz
 * aytganini yozdi (karta yoki buyurtma ochishda).
 */
export type PromoSmsConsentSource = 'kabinet' | 'bot' | 'staff';

export const PROMO_SMS_CONSENT_SOURCES: readonly PromoSmsConsentSource[] = [
  'kabinet',
  'bot',
  'staff',
];

export type PromoSmsCustomer = {
  phoneNumber?: string | null;
  /** O'chirilgan (faol emas) karta — reklama olmaydi; `undefined` — faol. */
  isActive?: boolean | null;
  /**
   * Qora ro'yxatda — rozilik bo'lsa ham reklama olmaydi (egasining qarori,
   * 2026-11-30): korxona bu odam bilan ishlamaydi, aksiya uni qaytarib chaqiradi.
   */
  isBlacklisted?: boolean | null;
  smsOptOut?: boolean | null;
  promoSmsConsentAt?: Date | string | null;
};

/** O'zbek mobil raqami (998 + 9 raqam) — reklama faqat shunga. */
function isUzMobile(phone: string | null | undefined): boolean {
  const digits = (phone ?? '').replace(/\D/g, '');
  return /^998\d{9}$/.test(digits);
}

export function canReceivePromoSms(customer: PromoSmsCustomer): boolean {
  if (customer.isActive === false) return false;
  if (customer.isBlacklisted) return false;
  if (customer.smsOptOut) return false;
  if (!customer.promoSmsConsentAt) return false;
  return isUzMobile(customer.phoneNumber);
}

/** Roziligi tozalanadigan maydonlar (voz kechish, raqam almashishi). */
export const PROMO_SMS_CONSENT_CLEARED = {
  promoSmsConsentAt: null,
  promoSmsConsentSource: null,
  promoSmsConsentById: null,
} as const;
