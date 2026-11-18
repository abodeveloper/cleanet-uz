import type { Locale } from '@/i18n/types';
import { useLocaleStore } from '@/stores/locale-store';

/** Forma va API uchun raqam stringini tozalash */
export function sanitizeNumberInput(value: string): string {
  let normalized = value.replace(/\s/g, '').replace(',', '.');
  normalized = normalized.replace(/[^\d.]/g, '');

  const dotIndex = normalized.indexOf('.');
  if (dotIndex === -1) return normalized;

  const intPart = normalized.slice(0, dotIndex);
  const decPart = normalized.slice(dotIndex + 1).replace(/\./g, '').slice(0, 2);
  return `${intPart}.${decPart}`;
}

/**
 * Pul maydoniga yoziladigan eng uzun butun qism — 10 xona
 * (9 999 999 999). Bazadagi pul ustunlari bundan katta sonni
 * sig'dirmaydi; maydon ortiqcha raqamni QABUL QILMAYDI, ya'ni odam xatoni
 * saqlashda emas, yozayotganda ko'radi. Faqat KIRITISH uchun —
 * `sanitizeNumberInput` ga qo'shilmagan, u katta jamilarni chizishda ham
 * ishlatiladi.
 */
export const MAX_MONEY_INPUT_DIGITS = 10;

export function limitMoneyInput(raw: string): string {
  const dot = raw.indexOf('.');
  const int = dot === -1 ? raw : raw.slice(0, dot);
  if (int.length <= MAX_MONEY_INPUT_DIGITS) return raw;
  return int.slice(0, MAX_MONEY_INPUT_DIGITS) + (dot === -1 ? '' : raw.slice(dot));
}

export function toNumberValue(value: string | number): number | null {
  if (typeof value === 'number') {
    return Number.isNaN(value) ? null : value;
  }

  // Minus saqlanadi — aks holda «-15000» formatMoney/formatNumber da
  // musbat bo‘lib chiqadi (xodim hisobidagi jarima shu xato bilan «+»).
  const trimmed = value.replace(/\s/g, '').replace(',', '.');
  const neg = trimmed.startsWith('-') || trimmed.startsWith('\u2212');
  const body = neg ? trimmed.slice(1) : trimmed;
  const sanitized = sanitizeNumberInput(body);
  if (!sanitized || sanitized === '.') return null;

  const num = Number(sanitized);
  if (Number.isNaN(num)) return null;
  return neg ? -num : num;
}

/**
 * API/formadan kelgan qiymat: "5.00" → "5", "5.50" → "5.5".
 * Inputga yuklash va blur da ishlatiladi.
 */
export function normalizeNumberInputValue(
  value: string | number | null | undefined,
): string {
  if (value == null || value === '') return '';
  const num = toNumberValue(typeof value === 'number' ? value : String(value));
  if (num === null) return '';
  if (Number.isInteger(num)) return String(num);
  // 5.5, 5.25 — ortiqcha nol yo'q
  return String(num);
}

/** Input ichida ko'rsatish: 12000 -> 12 000, 1400.5 -> 1 400,5 */
export function formatNumberInputDisplay(raw: string): string {
  if (!raw) return '';

  const sanitized = sanitizeNumberInput(raw);
  if (!sanitized) return '';

  const [intPart, decPart = ''] = sanitized.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

  // Yozayotganda "5," saqlansin
  if (!sanitized.includes('.')) return formattedInt;
  if (decPart === '') return `${formattedInt},`;

  // "5.00" → "5"; "5.50" → "5,5"; "5.10" → "5,1"
  const trimmedDec = decPart.replace(/0+$/, '');
  if (!trimmedDec) return formattedInt;
  return `${formattedInt},${trimmedDec}`;
}

/** Bo‘shliqlar hisobga olinmaydi — kursorni formatdan keyin tiklash uchun. */
function isNumberInputCaretChar(ch: string): boolean {
  return /\d/.test(ch) || ch === ',' || ch === '.';
}

/** Formatlangan matnda caret oldidagi raqam/,/. soni. */
export function countNumberInputCaretChars(
  formatted: string,
  caret: number,
): number {
  let count = 0;
  const end = Math.max(0, Math.min(caret, formatted.length));
  for (let i = 0; i < end; i++) {
    if (isNumberInputCaretChar(formatted[i]!)) count++;
  }
  return count;
}

/** Significant char soniga mos caret indeksi (formatlangan matnda). */
export function caretFromNumberInputCharCount(
  formatted: string,
  count: number,
): number {
  if (count <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (!isNumberInputCaretChar(formatted[i]!)) continue;
    seen++;
    if (seen >= count) return i + 1;
  }
  return formatted.length;
}

/** UI da ko'rsatish: 12000 -> 12 000, -343800 -> −343 800 */
export function formatNumber(value: string | number): string {
  const num = toNumberValue(value);
  if (num === null) return '0';

  // Minus belgisini alohida saqlaymiz — sanitizeNumberInput uni o'chiradi.
  const sign = num < 0 ? '−' : '';
  const abs = Math.abs(num);
  const isWhole = Number.isInteger(abs);
  const raw = isWhole ? String(abs) : abs.toFixed(2).replace(/\.?0+$/, '');
  return sign + formatNumberInputDisplay(sanitizeNumberInput(raw));
}

/**
 * O‘lcham / vazn / maydon ko‘rsatish.
 * "2.00" → "2", "2.50" → "2,5", bo‘sh → "".
 */
export function formatMeasureValue(
  value: string | number | null | undefined,
): string {
  if (value == null || value === '') return '';
  const num = toNumberValue(typeof value === 'number' ? value : String(value));
  if (num === null) return '';
  return formatNumber(num);
}

/**
 * m² o‘lchami: "4 m × 5 m = 20 m²" (ortiqcha .00 yo‘q).
 */
export function formatSqMeterLabel(opts: {
  width?: string | number | null;
  length?: string | number | null;
  area?: string | number | null;
}): string {
  const w = formatMeasureValue(opts.width);
  const l = formatMeasureValue(opts.length);
  const a = formatMeasureValue(opts.area);
  if (w && l && a) return `${w} m × ${l} m = ${a} m²`;
  if (w && l) return `${w} m × ${l} m`;
  if (a) return `${a} m²`;
  return '';
}

export function formatMoney(value: string | number): string {
  const num = toNumberValue(value);
  // NBSP — jadval tor bo‘lganda «12 000 so'm» qatorma-qator bo‘linib ketmasin.
  const nbsp = '\u00A0';
  const amount = formatNumber(num === null || !Number.isFinite(num) ? 0 : num).replace(
    / /g,
    nbsp,
  );
  return `${amount}${nbsp}${currencyWord()}`;
}

/**
 * Valyuta so'zi tanlangan alifboda: yangi alifboda «söm» — tarjima
 * matnlaridagi «{{amount}} so'm» ham o'sha yerda «söm» bo'ladi, bir ekranda
 * ikki xil yozilmasin.
 */
function currencyWord(): string {
  return useLocaleStore.getState().locale === 'uz-New' ? 'söm' : "so'm";
}

/** Grafik o‘qi uchun qisqa raqam — tilga qarab (200 ming / 200 тыс / 200k). */
export function formatCompactNumber(
  value: number,
  locale: Locale = 'uz-Latn',
): string {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';

  const labels =
    locale === 'en'
      ? { thousand: 'k', million: 'M', decimal: '.' as const }
      : locale === 'ru'
        ? { thousand: 'тыс', million: 'млн', decimal: ',' as const }
        : locale === 'uz-Cyrl'
          ? { thousand: 'минг', million: 'млн', decimal: ',' as const }
          : { thousand: 'ming', million: 'mln', decimal: ',' as const };

  const formatScaled = (n: number, divisor: number) => {
    const scaled = n / divisor;
    const rounded =
      Math.abs(scaled) >= 10
        ? Math.round(scaled)
        : Math.round(scaled * 10) / 10;
    const raw = Number.isInteger(rounded)
      ? String(rounded)
      : rounded.toFixed(1);
    return labels.decimal === ',' ? raw.replace('.', ',') : raw;
  };

  if (abs >= 1_000_000) {
    return `${sign}${formatScaled(abs, 1_000_000)} ${labels.million}`.trim();
  }
  if (abs >= 1_000) {
    const body = formatScaled(abs, 1_000);
    // Inglizcha: 200k (bo‘shsiz); boshqa tillar: 200 ming
    return locale === 'en'
      ? `${sign}${body}${labels.thousand}`
      : `${sign}${body} ${labels.thousand}`;
  }
  return `${sign}${formatNumber(abs)}`;
}

export function isPositiveNumber(value: string): boolean {
  const num = toNumberValue(value);
  return num !== null && num > 0;
}

export function isNonNegativeNumber(value: string): boolean {
  const num = toNumberValue(value);
  return num !== null && num >= 0;
}
