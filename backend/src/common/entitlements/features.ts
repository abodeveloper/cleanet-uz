/**
 * Funksiyalar katalogi. Yangisi: shu ro'yxat + `resolveEntitlements` qoidasi
 * + server eshigi (`CompanyFeaturesService.has`) + 4 tilda nom
 * (`entitlements.features.*`). Tariflar bazada (`company_plans`).
 */
export const COMPANY_FEATURES = [
  'ai_assistant',
  'customer_bot',
  'bot_ordering',
  'customer_bot_ai',
  'kabinet',
  'instagram',
  'instagram_ai',
  'customer_sms',
  'promo_sms',
  'face_login',
  'attendance',
  'telephony',
  'click_online',
] as const;
export type CompanyFeature = (typeof COMPANY_FEATURES)[number];

/**
 * Funksiya boshqasisiz ishlamaydi (2026-12-05): `all` — hammasi kerak, `any` —
 * bittasi yetadi. Tarif shunday saqlanmaydi (`CompanyPlansService`), tahrir
 * oynasi esa yoqqanda keraklisini qo'shadi, o'chirganda bog'liqini o'chiradi.
 * Rad etilgan: tekshirmaslik — tizim qulamaydi, lekin funksiya jim ishlamasdi
 * (masalan, botsiz «Bot AI», kirish yo'lisiz Kabinet).
 */
export type FeatureRequirement = {
  all?: readonly CompanyFeature[];
  any?: readonly CompanyFeature[];
};
export const FEATURE_REQUIRES: Partial<
  Record<CompanyFeature, FeatureRequirement>
> = {
  // Buyurtma bot orqali ham, Kabinetdan ham qoldiriladi (`withPlan`).
  bot_ordering: { any: ['customer_bot', 'kabinet'] },
  customer_bot_ai: { all: ['customer_bot'] },
  // Kabinetga bot orqali yoki SMS kod bilan kiriladi (`webLoginAvailable`).
  kabinet: { any: ['customer_bot', 'customer_sms'] },
  instagram_ai: { all: ['instagram'] },
  promo_sms: { all: ['customer_sms'] },
};

/**
 * Bot bor joyda Kabinet ham bor (egasi, 2026-12-26: «hammanikini kabinetga
 * o'tkazgan ma'qul»): bot ishlarni Kabinetda ochadi, Kabinetsiz tarifda esa
 * mijoz boshqa, eskicha bot ko'rardi. Tarifda alohida o'chirilmaydi; bitta
 * korxonadan super admin baribir olib qo'ya oladi (`revoke`).
 */
export const FEATURE_INCLUDES: Partial<
  Record<CompanyFeature, CompanyFeature[]>
> = { customer_bot: ['kabinet'] };

/** Yoqilgan, lekin kerakli funksiyasi yo'q funksiyalar. */
export function unmetRequirements(
  features: readonly string[],
): CompanyFeature[] {
  const on = new Set(features);
  return COMPANY_FEATURES.filter((f) => {
    const req = FEATURE_REQUIRES[f];
    if (!on.has(f) || !req) return false;
    if (req.all?.some((x) => !on.has(x))) return true;
    return Boolean(req.any && !req.any.some((x) => on.has(x)));
  });
}
