import { useCallback } from 'react';
import { formatDateValue, formatMonthYear } from '@/lib/format-date';
import { useLocaleStore } from '@/stores/locale-store';

export function useFormatDate() {
  const locale = useLocaleStore((s) => s.locale);

  const formatDate = useCallback(
    (value: string | number | Date) => formatDateValue(value, locale),
    [locale],
  );

  /**
   * Chop etiladigan/eksport qilinadigan matn uchun — «Ertaga» emas, aniq sana.
   * Sabab `formatDateValue` izohida.
   */
  const formatDateAbsolute = useCallback(
    (value: string | number | Date) =>
      formatDateValue(value, locale, { absolute: true }),
    [locale],
  );

  const formatDateTime = useCallback(
    (value: string | number | Date) =>
      formatDateValue(value, locale, { withTime: true }),
    [locale],
  );

  const formatMonth = useCallback(
    (year: number, monthIndex: number) =>
      formatMonthYear(year, monthIndex, locale),
    [locale],
  );

  return {
    formatDate,
    formatDateAbsolute,
    formatDateTime,
    formatMonth,
    locale,
  };
}
