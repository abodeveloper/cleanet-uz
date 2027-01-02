import { useCallback } from 'react';
import { useLocaleStore } from '@/stores/locale-store';
import { dictFor } from './resources';
import { getNestedValue, interpolate } from './utils';
import { onlinePayText } from './online-pay-name';
import type { TranslationParams } from './types';

export function useTranslation() {
  const locale = useLocaleStore((s) => s.locale);
  const setLocale = useLocaleStore((s) => s.setLocale);

  const t = useCallback(
    (key: string, params?: TranslationParams) => {
      const value =
        getNestedValue(dictFor(locale) as Record<string, unknown>, key) ?? key;
      return onlinePayText(key, interpolate(value, params));
    },
    [locale],
  );

  return { t, locale, setLocale };
}
