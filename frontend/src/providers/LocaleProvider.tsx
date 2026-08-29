import { useEffect } from 'react';
import { useLocaleStore } from '@/stores/locale-store';
import { applyHtmlLang } from './html-lang';

interface LocaleProviderProps {
  children: React.ReactNode;
}

export function LocaleProvider({ children }: LocaleProviderProps) {
  const locale = useLocaleStore((s) => s.locale);

  useEffect(() => {
    applyHtmlLang(locale);
  }, [locale]);

  return <>{children}</>;
}
