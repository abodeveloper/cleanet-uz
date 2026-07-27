import { useCallback } from 'react';
import { useLocaleStore } from '@/stores/locale-store';
import { resources } from './resources';
import { getNestedValue, interpolate } from './utils';
import type { TranslationParams } from './types';

export function useTranslation() {
  const locale = useLocaleStore((s) => s.locale);
  const setLocale = useLocaleStore((s) => s.setLocale);

  const t = useCallback(
    (key: string, params?: TranslationParams) => {
      const value =
        getNestedValue(resources[locale] as Record<string, unknown>, key) ??
        getNestedValue(resources['uz-Latn'] as Record<string, unknown>, key) ??
        key;
      return interpolate(value, params);
    },
    [locale],
  );

  return { t, locale, setLocale };
}
