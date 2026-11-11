import {
  CalendarCheck,
  CalendarClock,
  PackageCheck,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import type { TimeWindowKind } from '@/modules/orders/utils/time-window';
import { DeadlineBadge } from '@/components/orders/DeadlineBadge';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  resolveDeadlineDisplayLines,
  type DeadlineDisplayKind,
  type DeadlineDisplayOrder,
} from '@/modules/orders/utils/order-deadline-display';

function lineLabel(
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
const LINE_META: Record<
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
    chip: 'bg-rose-500/10 text-rose-700 dark:text-rose-400',
  },
  visit: {
    Icon: CalendarClock,
    chip: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
  },
};

/**
 * Buyurtmalar jadvalidagi muddat katakchasi.
 * Va’da va yetkazish vaqtini bitta sanaga yig‘maydi — alohida yorliq bilan.
 */
export function OrderDeadlineCell({
  order,
}: {
  order: DeadlineDisplayOrder & {
    status?: string | null;
    deliveredAt?: string | null;
    completedAt?: string | null;
    pickedUpAt?: string | null;
    readyAt?: string | null;
    deliveryWindowEnd?: string | null;
    deliveryWindowKind?: TimeWindowKind | null;
  };
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const lines = resolveDeadlineDisplayLines(order);

  if (!lines.length) {
    return <span className="text-muted-foreground">—</span>;
  }

  // Muddat qatori — yetkazish yoki «Tayyor bo'ldi» bo'lsa so'nik iz.
  const hasDelivery = lines.some(
    (l) => l.kind === 'delivery' || l.kind === 'delivered' || l.kind === 'ready',
  );

  return (
    <div className="flex min-w-42 flex-col items-start gap-2">
      {lines.map((line) => {
        const secondary = line.kind === 'promise' && hasDelivery;
        const { Icon, chip } = LINE_META[line.kind];
        return (
          <div
            key={line.kind}
            className={cn(
              'flex w-full items-start gap-2',
              secondary && 'opacity-75',
            )}
          >
            <span
              className={cn(
                'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md',
                secondary
                  ? 'bg-muted text-muted-foreground'
                  : chip,
              )}
              aria-hidden
            >
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-[11px] font-medium leading-none text-muted-foreground">
                {lineLabel(line.kind, t)}
              </p>
              <p
                className={cn(
                  'whitespace-nowrap text-sm leading-snug tabular-nums',
                  secondary
                    ? 'font-normal text-muted-foreground'
                    : 'font-semibold text-foreground',
                )}
              >
                {formatDateTime(line.at)}
              </p>
            </div>
          </div>
        );
      })}
      <DeadlineBadge
        deliveryScheduledAt={order.deliveryScheduledAt}
        deliveryWindowEnd={order.deliveryWindowEnd}
        deliveryWindowKind={order.deliveryWindowKind}
        promisedAt={order.promisedAt}
        readyAt={order.readyAt}
        status={order.status}
        deliveredAt={order.deliveredAt}
        completedAt={order.completedAt}
        fulfillmentMode={order.fulfillmentMode}
        pickedUpAt={order.pickedUpAt}
      />
    </div>
  );
}
