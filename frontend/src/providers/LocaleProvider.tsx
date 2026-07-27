import { useEffect } from 'react';
import { useLocaleStore } from '@/stores/locale-store';
import type { Locale } from '@/i18n/types';

const HTML_LANG: Record<Locale, string> = {
  'uz-Latn': 'uz',
  'uz-Cyrl': 'uz-Cyrl',
  ru: 'ru',
  en: 'en',
};

interface LocaleProviderProps {
  children: React.ReactNode;
}

export function LocaleProvider({ children }: LocaleProviderProps) {
  const locale = useLocaleStore((s) => s.locale);

  useEffect(() => {
    document.documentElement.lang = HTML_LANG[locale];
  }, [locale]);

  return <>{children}</>;
}

export function initLocaleFromStorage() {
  const locale = useLocaleStore.getState().locale;
  document.documentElement.lang = HTML_LANG[locale];
}
