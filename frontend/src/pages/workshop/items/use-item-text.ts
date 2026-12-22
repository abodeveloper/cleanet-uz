import { useMemo } from 'react';
import { useNow } from '@/hooks/useNow';
import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { businessDayKey, formatTimeOfDay } from '@/lib/format-date';
import type { ItemFormat } from '@/modules/operations';
import { useAuthStore } from '@/stores/auth-store';
import { canAccessRoute } from '@/lib/role-access';

/** «Buyumlar», «Joylar» va buyum sahifasi vaqtni bir xil aytadi. */
export function useItemFormat(): ItemFormat {
  const { locale } = useTranslation();
  const { formatDateTimeCompact } = useFormatDate();
  const now = useNow();
  return useMemo(
    () => ({
      dateTime: formatDateTimeCompact,
      time: (iso) => formatTimeOfDay(iso, locale),
      isToday: (iso) => businessDayKey(iso) === businessDayKey(now),
      now: new Date(now),
    }),
    [formatDateTimeCompact, locale, now],
  );
}

/** Rahbar va menejerda to'liq sahifa, qolganlarda narx va telefonsiz qisqasi. */
export function useItemPath() {
  const role = useAuthStore((s) => s.user?.role);
  const full = canAccessRoute(role, '/orders/:orderId/items/:itemId');
  return (item: { orderId: string; itemId: string }) =>
    full ? `/orders/${item.orderId}/items/${item.itemId}` : `/workshop/items/${item.itemId}`;
}
