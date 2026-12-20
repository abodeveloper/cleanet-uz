import {
  CalendarCheck,
  CalendarClock,
  PackageCheck,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import type { DeadlineDisplayKind } from '@/modules/orders/utils/order-deadline-display';

export function deadlineLineLabel(
  kind: DeadlineDisplayKind,
  t: (key: string) => string,
): string {
  if (kind === 'visit') return t('tasks.fields.visitAt');
  if (kind === 'delivery') return t('orderDeadline.listDelivery');
  if (kind === 'delivered') return t('orderDeadline.listDelivered');
  if (kind === 'ready') return t('orderDeadline.listReady');
  return t('orderDeadline.listPromise');
}

/** Tafsilotdagi InfoRow tone'lari bilan mos — jadvalda ham bir xil til. */
export const DEADLINE_LINE_META: Record<
  DeadlineDisplayKind,
  { Icon: LucideIcon; chip: string }
> = {
  delivery: {
    Icon: CalendarCheck,
    chip: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',
  },
  ready: {
    Icon: PackageCheck,
    chip: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  },
  delivered: {
    Icon: CalendarCheck,
    chip: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  },
  promise: {
    Icon: Timer,
    // Rangi muddatga qarab — `PROMISE_CHIP`.
    chip: 'bg-muted text-muted-foreground',
  },
  visit: {
    Icon: CalendarClock,
    chip: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
  },
};
