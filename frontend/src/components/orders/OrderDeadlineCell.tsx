import type { TimeWindowKind } from '@/modules/orders/utils/time-window';
import { DeadlineBadge } from '@/components/orders/DeadlineBadge';
import { DEADLINE_LINE_META, deadlineLineLabel } from '@/components/orders/deadline-line';
import { useFormatDate, useTranslation } from '@/i18n';
import {
  resolveOrderDeadline,
  type DeadlineUrgency,
} from '@/modules/orders/utils/deadline-urgency';
import { cn } from '@/lib/utils';
import {
  resolveDeadlineDisplayLines,
  type DeadlineDisplayOrder,
} from '@/modules/orders/utils/order-deadline-display';

/**
 * Va'da ikonkasi faqat diqqat kerak bo'lganda rangli: har qatorda qizil
 * turganda haqiqiy kechikish ko'rinmay qolardi (rahbar, 2026-12-18).
 */
const PROMISE_CHIP: Partial<Record<NonNullable<DeadlineUrgency>, string>> = {
  overdue: 'bg-rose-500/10 text-rose-700 dark:text-rose-400',
  today: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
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
  const { formatDateTime, formatDateTimeCompact } = useFormatDate();
  const lines = resolveDeadlineDisplayLines(order);

  if (!lines.length) {
    return <span className="text-muted-foreground">—</span>;
  }

  // Muddat qatori — yetkazish yoki «Tayyor bo'ldi» bo'lsa so'nik iz.
  const hasDelivery = lines.some(
    (l) => l.kind === 'delivery' || l.kind === 'delivered' || l.kind === 'ready',
  );

  // `DeadlineBadge` bilan BIR manba — ikonka va belgi bir xil gapirsin.
  const deadline = resolveOrderDeadline(order);
  const promiseChip =
    deadline.source === 'promise' && deadline.urgency
      ? PROMISE_CHIP[deadline.urgency]
      : undefined;

  return (
    <div className="flex flex-col items-start gap-2">
      {lines.map((line) => {
        const secondary = line.kind === 'promise' && hasDelivery;
        const { Icon, chip } = DEADLINE_LINE_META[line.kind];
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
                  : (line.kind === 'promise' && promiseChip) || chip,
              )}
              aria-hidden
            >
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-[11px] font-medium leading-none text-muted-foreground">
                {deadlineLineLabel(line.kind, t)}
              </p>
              <p
                className={cn(
                  'whitespace-nowrap text-sm leading-snug tabular-nums',
                  secondary
                    ? 'font-normal text-muted-foreground'
                    : 'font-semibold text-foreground',
                )}
                title={formatDateTime(line.at)}
              >
                {formatDateTimeCompact(line.at)}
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
        originalPromisedAt={order.originalPromisedAt}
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
