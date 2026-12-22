import { useCallback } from 'react';
import { formatDateTimeRangeShort, formatDateTimeShort, formatDateValue, formatMonthYear } from '@/lib/format-date';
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

  /** Zich jadval uchun qisqa ko'rinish — to'lig'ini `title` ga qo'ying. */
  const formatDateTimeCompact = useCallback(
    (value: string | number | Date) => formatDateTimeShort(value, locale),
    [locale],
  );

  /** Boshlanish → tugash, bitta qatorga sig'adigan. */
  const formatRangeCompact = useCallback(
    (start: string | number | Date, end: string | number | Date) =>
      formatDateTimeRangeShort(start, end, locale),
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
    formatDateTimeCompact,
    formatRangeCompact,
    formatMonth,
    locale,
  };
}
