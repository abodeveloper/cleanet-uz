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
