import { useLocaleStore } from '@/stores/locale-store';
import { dictFor } from './resources';
import { getNestedValue, interpolate } from './utils';
import { onlinePayText } from './online-pay-name';
import type { Locale, TranslationParams } from './types';

/** React tashqarisida (hooklar, util) tarjima uchun */
export function translate(key: string, params?: TranslationParams): string {
  const locale = useLocaleStore.getState().locale;
  const value =
    getNestedValue(dictFor(locale) as Record<string, unknown>, key) ?? key;
  return typeof value === 'string' ? onlinePayText(key, interpolate(value, params)) : key;
}

/**
 * Aniq bir TILDA tarjima — foydalanuvchi interfeysidan mustaqil. Chop
 * etiladigan qog'oz korxona tilida chiqadi (`companies.print_locale`).
 */
export function translateIn(
  locale: Locale,
  key: string,
  params?: TranslationParams,
): string {
  const value =
    getNestedValue(dictFor(locale) as Record<string, unknown>, key) ?? key;
  return typeof value === 'string' ? interpolate(value, params) : key;
}
