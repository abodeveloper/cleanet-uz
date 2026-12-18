import { useCompanyBranding } from '@/modules/companies';
import type { Locale } from '@/i18n/types';
import { useLocaleLoaded } from '@/i18n/useLocaleLoaded';

/** Backend `common/settings/print-locale.ts` bilan bir xil ro'yxat. */
export const PRINT_LOCALES: Locale[] = ['uz-Latn', 'uz-New', 'uz-Cyrl', 'ru', 'en'];

export function resolvePrintLocale(value: unknown): Locale {
  return PRINT_LOCALES.includes(value as Locale) ? (value as Locale) : 'uz-Latn';
}

/**
 * Yorliq va chek tili — KORXONA sozlamasi (`printLocale`), xodimning
 * interfeys tili emas. Yuklanmaguncha va eski serverda — o'zbek lotin.
 */
export function usePrintLocale(): Locale {
  const { data } = useCompanyBranding();
  const locale = resolvePrintLocale(data?.printLocale);
  // Oldindan: chop etish tugmasi bosilganda qog'oz tili tayyor bo'lsin.
  useLocaleLoaded(locale);
  return locale;
}
