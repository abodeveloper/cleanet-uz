import { useLocaleStore } from '@/stores/locale-store';
import { resources } from './resources';
import { getNestedValue, interpolate } from './utils';
import type { TranslationParams } from './types';

/** React tashqarisida (hooklar, util) tarjima uchun */
export function translate(key: string, params?: TranslationParams): string {
  const locale = useLocaleStore.getState().locale;
  const value =
    getNestedValue(resources[locale] as Record<string, unknown>, key) ??
    getNestedValue(resources['uz-Latn'] as Record<string, unknown>, key) ??
    key;
  return typeof value === 'string' ? interpolate(value, params) : key;
}
