/**
 * Shaxsiy ma'lumotlarga rozilik — Kabinetning BITTA qoida joyi.
 *
 * - Rozilik bo'lmasa shaxsiy endpointlar `CONSENT_REQUIRED` qaytaradi
 *   (`CustomerAppService.resolve`); `me`, rozilik, chiqish va til — ochiq,
 *   aks holda mijoz darvozadan chiqolmasdi.
 * - Kirish ekranidagi belgi — faqat yorliq: kirgach frontend shu endpointga
 *   yozadi. Login endpointlariga bayroq qo'shilmadi (rad etildi): to'rt xil
 *   kirish yo'li bor, botda yoki operator ochgan mijoz esa kirish ekranini
 *   umuman ko'rmaydi — bir martalik oyna hammasini qoplaydi.
 * - Rozilik ODAMGA tegishli (`selfId`): oila a'zosining kartasini ko'rayotgan
 *   odam o'z roziligini beradi; raqam almashsa saqlanadi (aksiya SMS
 *   roziligidan farqli — u raqamga tegishli).
 *
 * 2 — avtomatik yordamchi (AI): xabar va ovoz matni AI xizmatiga yuboriladi
 * (owner, 2026-12-25). Hamma mijozdan bir marta qayta so'raladi.
 */
export const PRIVACY_POLICY_VERSION = 2;

/** Siyosat matni oxirgi marta o'zgargan kun (sahifada ko'rsatiladi). */
export const PRIVACY_POLICY_DATE = '2026-12-25';

export type PrivacyConsentChannel = 'telegram' | 'web';

export function hasPrivacyConsent(version: number | null | undefined): boolean {
  return (version ?? 0) >= PRIVACY_POLICY_VERSION;
}
