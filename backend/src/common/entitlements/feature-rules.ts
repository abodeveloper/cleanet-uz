/**
 * Funksiya qarorlarining SOF qismlari — server eshigi ham
 * (`CustomerSmsService.policy`, `CompanyAiSettingsService.resolveLlmConfig`),
 * `resolveEntitlements` ham SHU funksiyalarni chaqiradi. Ikkinchi nusxa
 * yozilmaydi: aks holda super admin ko'radigan holat haqiqiy eshikdan
 * ajralib qolardi (`company-entitlements-parity.spec.ts`).
 */

/** Mijoz SMS'i nega o'chiq: platforma → super admin ruxsati → korxona. */
export type SmsOffReason = 'platform' | 'not_allowed' | 'company';

export function smsOffReason(input: {
  platformOn: boolean;
  smsAllowed: boolean | null | undefined;
  customerSmsEnabled: boolean | null | undefined;
}): SmsOffReason | null {
  if (!input.platformOn) return 'platform';
  if (input.smsAllowed === false) return 'not_allowed';
  if (!input.customerSmsEnabled) return 'company';
  return null;
}

/**
 * Model chaqirilmaydi: super admin o'chirgichi (`switch`) o'z kalitidan ham
 * ustun, keyin tarif shu AI funksiyasini bermagan (`plan`), keyin obuna yangi
 * ishni yopgan (`subscription`).
 */
export type AiBlockReason = 'switch' | 'plan' | 'subscription';

export function aiBlockReason(input: {
  aiEnabled: boolean | null | undefined;
  /** Tarif + qo'shimcha shu AI funksiyasini beradimi (`hasFeature`). */
  entitled: boolean;
  newWork: boolean;
}): AiBlockReason | null {
  if (input.aiEnabled === false) return 'switch';
  if (!input.entitled) return 'plan';
  if (!input.newWork) return 'subscription';
  return null;
}
