/**
 * Raqam/pul formatlash — `frontend/src/lib/number-format.ts` bilan bir xil qoidalar
 * (12000 → «12 000», manfiy uchun «−»). Web input caret yordamchilari bu yerda yo'q:
 * RN'da ular kerak emas.
 */
import type { Locale } from '~/i18n/types';

export function sanitizeNumberInput(value: string): string {
  let normalized = value.replace(/\s/g, '').replace(',', '.');
  normalized = normalized.replace(/[^\d.]/g, '');

  const dotIndex = normalized.indexOf('.');
  if (dotIndex === -1) return normalized;

  const intPart = normalized.slice(0, dotIndex);
  const decPart = normalized.slice(dotIndex + 1).replace(/\./g, '').slice(0, 2);
  return `${intPart}.${decPart}`;
}

/** Web `lib/number-format.ts` → `limitMoneyInput` bilan bir xil chegara. */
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
  const sanitized = sanitizeNumberInput(value);
  if (!sanitized || sanitized === '.') return null;
  const num = Number(sanitized);
  return Number.isNaN(num) ? null : num;
}

export function formatNumberInputDisplay(raw: string): string {
  if (!raw) return '';
  const sanitized = sanitizeNumberInput(raw);
  if (!sanitized) return '';

  const [intPart, decPart = ''] = sanitized.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

  if (!sanitized.includes('.')) return formattedInt;
  if (decPart === '') return `${formattedInt},`;

  const trimmedDec = decPart.replace(/0+$/, '');
  if (!trimmedDec) return formattedInt;
  return `${formattedInt},${trimmedDec}`;
}

export function formatNumber(value: string | number): string {
  const num = toNumberValue(value);
  if (num === null) return '0';
  const sign = num < 0 ? '−' : '';
  const abs = Math.abs(num);
  const isWhole = Number.isInteger(abs);
  const raw = isWhole ? String(abs) : abs.toFixed(2).replace(/\.?0+$/, '');
  return sign + formatNumberInputDisplay(sanitizeNumberInput(raw));
}

export function formatMoney(value: string | number): string {
  const num = toNumberValue(value);
  const nbsp = ' ';
  const amount = formatNumber(
    num === null || !Number.isFinite(num) ? 0 : num,
  ).replace(/ /g, nbsp);
  return `${amount}${nbsp}so'm`;
}

export function formatMeasureValue(
  value: string | number | null | undefined,
): string {
  if (value == null || value === '') return '';
  const num = toNumberValue(typeof value === 'number' ? value : String(value));
  if (num === null) return '';
  return formatNumber(num);
}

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
      Math.abs(scaled) >= 10 ? Math.round(scaled) : Math.round(scaled * 10) / 10;
    const raw = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
    return labels.decimal === ',' ? raw.replace('.', ',') : raw;
  };

  if (abs >= 1_000_000) {
    return `${sign}${formatScaled(abs, 1_000_000)} ${labels.million}`.trim();
  }
  if (abs >= 1_000) {
    const body = formatScaled(abs, 1_000);
    return locale === 'en'
      ? `${sign}${body}${labels.thousand}`
      : `${sign}${body} ${labels.thousand}`;
  }
  return `${sign}${formatNumber(abs)}`;
}

/**
 * Koordinata kiritish — 6 xonagacha kasr va ixtiyoriy minus.
 *
 * `sanitizeNumberInput` pul uchun: u kasrni 2 xonaga qisqartiradi va
 * koordinatani ~1 km ga siljitib yuboradi.
 */
export function sanitizeCoordinate(value: string): string {
  const cleaned = value.replace(',', '.').replace(/[^\d.-]/g, '');
  const negative = cleaned.startsWith('-');
  const digits = cleaned.replace(/-/g, '');
  const [whole, ...rest] = digits.split('.');
  const fraction = rest.join('').slice(0, 6);
  const body = digits.includes('.') ? `${whole}.${fraction}` : whole;
  return negative ? `-${body}` : body;
}

export function isPositiveNumber(value: string): boolean {
  const num = toNumberValue(value);
  return num !== null && num > 0;
}

export function isNonNegativeNumber(value: string): boolean {
  const num = toNumberValue(value);
  return num !== null && num >= 0;
}

export function normalizeNumberInputValue(
  value: string | number | null | undefined,
): string {
  if (value == null || value === '') return '';
  const num = toNumberValue(typeof value === 'number' ? value : String(value));
  if (num === null) return '';
  return String(num);
}
