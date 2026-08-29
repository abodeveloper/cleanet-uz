import { AlertTriangle, CalendarClock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/i18n';
import {
  orderDeadlineUrgency,
  type DeadlineUrgency,
} from '@/modules/orders/utils/deadline-urgency';
import { cn } from '@/lib/utils';

/**
 * Muddat signali — Tezkor badge dan alohida.
 * Faqat «Kechikkan» va «Bugun» ko‘rsatiladi (kelgusi shovqin bermaydi).
 */
export function DeadlineBadge({
  deliveryScheduledAt,
  promisedAt,
  urgency: urgencyProp,
  className,
}: {
  deliveryScheduledAt?: string | null;
  promisedAt?: string | null;
  urgency?: DeadlineUrgency;
  className?: string;
}) {
  const { t } = useTranslation();
  const urgency =
    urgencyProp ??
    orderDeadlineUrgency({ deliveryScheduledAt, promisedAt });

  if (urgency !== 'overdue' && urgency !== 'today') return null;

  const isOverdue = urgency === 'overdue';
  const Icon = isOverdue ? AlertTriangle : CalendarClock;

  return (
    <Badge
      variant={isOverdue ? 'danger' : 'warning'}
      className={cn('max-w-full gap-1', className)}
    >
      <Icon className="size-3 shrink-0" />
      <span className="truncate">
        {isOverdue
          ? t('orderDeadline.overdue')
          : t('orderDeadline.today')}
      </span>
    </Badge>
  );
}
