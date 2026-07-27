import { useCallback } from 'react';
import { formatDateValue } from '@/lib/format-date';
import { useLocaleStore } from '@/stores/locale-store';

export function useFormatDate() {
  const locale = useLocaleStore((s) => s.locale);

  const formatDate = useCallback(
    (value: string | number | Date) => formatDateValue(value, locale),
    [locale],
  );

  const formatDateTime = useCallback(
    (value: string | number | Date) =>
      formatDateValue(value, locale, { withTime: true }),
    [locale],
  );

  return { formatDate, formatDateTime, locale };
}
