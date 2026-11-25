/**
 * Brauzerdagi Kabinet (SMS kod bilan kirilgan) tokeni — BRAUZERDA saqlanadi.
 *
 * Telegram'da token faqat xotirada: ilova har ochilganda `initData` bilan
 * bepul qayta beriladi. Brauzerda esa har kirish pullik SMS — sahifa
 * yangilanganda token yo'qolmasin. Token serverda yopiladi («Chiqish»,
 * raqam o'zgarishi) — bu yerda saqlangani o'sha zahoti o'ladi.
 *
 * Faqat shu fayl `localStorage` ga tegadi (guard: `customer-app.spec.ts`).
 * Har o'qish/yozish try/catch: yopiq rejim yoki taqiqlangan saqlash.
 */
const tokenKey = (companyId: string) => `cleanet-kabinet-${companyId}`;
const LOCALE_KEY = 'cleanet-kabinet-locale';

export function readWebToken(companyId: string): string | null {
  try {
    return window.localStorage.getItem(tokenKey(companyId));
  } catch {
    return null;
  }
}

export function saveWebToken(companyId: string, token: string): void {
  try {
    window.localStorage.setItem(tokenKey(companyId), token);
  } catch {
    // Saqlab bo'lmadi — sessiya shu sahifa ochiqligicha ishlaydi.
  }
}

export function clearWebToken(companyId: string): void {
  try {
    window.localStorage.removeItem(tokenKey(companyId));
  } catch {
    // e'tiborsiz
  }
}

export function readWebLocale(): string | null {
  try {
    return window.localStorage.getItem(LOCALE_KEY);
  } catch {
    return null;
  }
}

export function saveWebLocale(locale: string): void {
  try {
    window.localStorage.setItem(LOCALE_KEY, locale);
  } catch {
    // e'tiborsiz
  }
}
