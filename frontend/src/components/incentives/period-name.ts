import { useCallback } from 'react';
import { useFormatDate } from '@/i18n';
import { incentivePeriodLabel } from '@/modules/incentives';

/**
 * Davr NOMI — ikki sana emas (`incentivePeriodLabel`, mobil ham ulashadi):
 * kun «26 sentabr 2026», hafta «21–27 sentabr 2026», oy «Sentabr 2026».
 * «21 sentabr 2026 — 27 sentabr 2026» qatorni cho'zib, ustunlarni
 * tekislab bo'lmas qilardi.
 */
export function useIncentivePeriodName() {
  const { formatDateAbsolute, formatMonth } = useFormatDate();
  return useCallback(
    (start: string, period: 'day' | 'week' | 'month', withYear = true) =>
      period === 'day'
        ? formatDateAbsolute(start)
        : incentivePeriodLabel(start, period, formatMonth, withYear),
    [formatDateAbsolute, formatMonth],
  );
}
