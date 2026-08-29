import { useCallback } from 'react';
import { uzLatn, type TranslationSchema } from 'shared-locales/uz-latn';
import { uzCyrl } from 'shared-locales/uz-cyrl';
import { ru } from 'shared-locales/ru';
import { en } from 'shared-locales/en';
import { useLocaleStore } from './locale-store';
import type { Locale, TranslationParams } from './types';

export const resources: Record<Locale, TranslationSchema> = {
  'uz-Latn': uzLatn,
  'uz-Cyrl': uzCyrl,
  ru,
  en,
};

export const LOCALE_OPTIONS: { value: Locale; label: string; short: string }[] = [
  { value: 'uz-Latn', label: "O'zbekcha", short: 'UZ' },
  { value: 'uz-Cyrl', label: 'Ўзбекча', short: 'ЎЗ' },
  { value: 'ru', label: 'Русский', short: 'RU' },
  { value: 'en', label: 'English', short: 'EN' },
];

function getNestedValue(
  obj: Record<string, unknown>,
  path: string,
): string | undefined {
  const value = path.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in acc) {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, obj);
  return typeof value === 'string' ? value : undefined;
}

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
    String(params[key] ?? ''),
  );
}

function lookup(locale: Locale, key: string, params?: TranslationParams) {
  const value =
    getNestedValue(resources[locale] as Record<string, unknown>, key) ??
    getNestedValue(resources['uz-Latn'] as Record<string, unknown>, key) ??
    key;
  return interpolate(value, params);
}

export function useTranslation() {
  const locale = useLocaleStore((s) => s.locale);
  const setLocale = useLocaleStore((s) => s.setLocale);

  const t = useCallback(
    (key: string, params?: TranslationParams) => lookup(locale, key, params),
    [locale],
  );

  return { t, locale, setLocale };
}

/** React tashqarisida (interceptor, util) tarjima uchun. */
export function translate(key: string, params?: TranslationParams): string {
  return lookup(useLocaleStore.getState().locale, key, params);
}

export { useLocaleStore };
export type { Locale, TranslationParams };

// Ulashilgan modullar `@/i18n` dan shu yordamchilarni ham kutadi.
export { useFormatDate, useLabels, useOrderStatusLabel } from './hooks';
