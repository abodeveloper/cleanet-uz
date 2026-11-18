/**
 * Chop etiladigan qog'oz (buyum yorlig'i, buyurtma cheki) tili — KORXONA
 * sozlamasi, xodimniki EMAS (foydalanuvchi bilan kelishilgan, 2026-11-18).
 * Xodimlar interfeysni har xil tilda ishlatadi, mijoz qo'liga tushadigan
 * qog'oz esa bitta korxonada bir xil bo'lishi kerak.
 *
 * Kodlar web interfeys tillari bilan bir xil (`frontend/src/i18n/types.ts`).
 * `uz-New` — yangi o'zbek lotin alifbosi.
 */
export const PRINT_LOCALES = ['uz-Latn', 'uz-New', 'uz-Cyrl', 'ru', 'en'] as const;
export type PrintLocale = (typeof PRINT_LOCALES)[number];

/** Standart — bugungi xatti-harakat: o'zbek lotin. */
export const DEFAULT_PRINT_LOCALE: PrintLocale = 'uz-Latn';

export function sanitizePrintLocale(value: unknown): PrintLocale {
  return (PRINT_LOCALES as readonly unknown[]).includes(value)
    ? (value as PrintLocale)
    : DEFAULT_PRINT_LOCALE;
}
