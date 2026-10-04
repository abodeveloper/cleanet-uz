import { useCallback } from 'react';
import { useTranslation } from '@/i18n';
import type { IncentiveUnit } from './types';

/**
 * Rag'bat matnlari birlikka bog'liq («400 m²» / «60 buyurtma»): shablonlar
 * `{{unit}}` bilan yozilgan. Bu hook har chaqiruvga birlikni o'zi qo'shadi
 * — aks holda biror joyda unutilsa ekranda xom «{{unit}}» chiqardi.
 * Web va mobil ulashadi.
 */
export function useIncentiveT(unit: IncentiveUnit | undefined) {
  const { t } = useTranslation();
  const unitLabel = t(`incentives.unit.${unit ?? 'sqm'}`);
  return useCallback(
    (key: string, params: Record<string, string | number> = {}) =>
      t(key, { unit: unitLabel, ...params }),
    [t, unitLabel],
  );
}
