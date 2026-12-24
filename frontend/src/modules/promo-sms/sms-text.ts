/**
 * SMS matnini serverdagidek tozalash va sanash — `customer-sms.ts` dagi
 * `smsPlain` va `smsSegments` ning nusxasi. Ilgari ekran hamma matnni 160
 * belgidan sanardi: kirill yoki emoji bor matn «1 SMS» ko'rinib, serverda
 * 2–3 SMS chiqardi (narxi boshqa yoki «juda uzun» deb rad etilardi).
 */
const LATIN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 \n\r.,!?:;\'"@#$%&()*+-/<=>_';
/** Lotinda ruxsat, lekin har biri ikki joy egallaydi. */
const LATIN_DOUBLE = '{}[]\\^';

export function smsPlain(value: string): string {
  return value
    .replace(/[\u2018\u2019\u02bb\u02bc`]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u00ab\u00bb\u201c\u201d\u201e]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u2116\s*/g, 'No ')
    .replace(/[~|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/** SMS'ni qimmat (70 belgilik) tarifga o'tkazadigan birinchi belgi; yo'q bo'lsa `null`. */
export function smsCostlyChar(text: string): string | null {
  return [...text].find((ch) => !LATIN.includes(ch) && !LATIN_DOUBLE.includes(ch)) ?? null;
}

export function smsParts(text: string): number {
  const chars = [...text];
  if (!chars.length) return 0;
  if (smsCostlyChar(text) === null) {
    const len = chars.reduce((n, ch) => n + (LATIN_DOUBLE.includes(ch) ? 2 : 1), 0);
    return len <= 160 ? 1 : Math.ceil(len / 153);
  }
  const len = chars.reduce((n, ch) => n + (ch.length > 1 ? 2 : 1), 0);
  return len <= 70 ? 1 : Math.ceil(len / 67);
}
