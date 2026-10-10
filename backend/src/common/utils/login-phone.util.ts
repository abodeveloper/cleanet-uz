/**
 * Kirish telefoni — bazada BITTA shaklda: `+998XXXXXXXXX`.
 *
 * Login telefonni aynan mos satr bo'yicha qidiradi, shuning uchun
 * `998901234567` va `+998 90 123 45 67` bazaga turlicha tushsa ular ikki
 * xil foydalanuvchi bo'lib qoladi: takror tekshiruvi o'tib ketadi, odam esa
 * boshqacha yozib kira olmaydi.
 */
export const LOGIN_PHONE_PATTERN = /^\+998\d{9}$/;

/**
 * Bo'shliq, tire va qavslarni olib tashlab kanonik shaklga keltiradi.
 * Tanib bo'lmagan qiymat O'ZGARISHSIZ qaytadi — uni `LOGIN_PHONE_PATTERN`
 * rad etadi (taxmin qilib «tuzatish» boshqa odamning raqamini yozardi).
 */
export function normalizeLoginPhone(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!/^\+?[\d\s()-]+$/.test(trimmed)) return trimmed;

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('998')) return `+${digits}`;
  if (digits.length === 9) return `+998${digits}`;
  return trimmed;
}
