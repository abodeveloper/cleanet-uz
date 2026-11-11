import { AlertTriangle, CalendarClock, CheckCircle2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/i18n';
import {
  resolveOrderDeadline,
  type DeadlineClosedOutcome,
  type DeadlineSource,
  type DeadlineUrgency,
} from '@/modules/orders/utils/deadline-urgency';
import { cn } from '@/lib/utils';
import type { TimeWindowKind } from '@/modules/orders/utils/time-window';

/**
 * Muddat signali — Tezkor badge dan alohida.
 * Ochiq: faqat «Kechikkan» / «Bugun».
 * Yopilgan: «Vaqtida …» / «Kechikib …» (yetkazilgan vaqt ↔ muddat).
 *
 * JOYIDA YUVISHDA matn TASHRIF haqida bo'ladi va faqat yuvuvchi hali
 * yetib bormaganda chiqadi (`source === 'visit'`). Qaror bu yerda emas —
 * `resolveOrderDeadline` da: shu sababli chaqirganda `fulfillmentMode`
 * (va joyida yuvish uchun `pickedUpAt`) uzatilishi kerak.
 */
export function DeadlineBadge({
  deliveryScheduledAt,
  deliveryWindowEnd,
  deliveryWindowKind,
  promisedAt,
  readyAt,
  status,
  deliveredAt,
  completedAt,
  urgency: urgencyProp,
  source: sourceProp,
  closedOutcome: closedOutcomeProp,
  fulfillmentMode,
  pickedUpAt,
  className,
}: {
  deliveryScheduledAt?: string | null;
  /** Yetkazish oralig'i oxiri — kechikish oxiridan sanaladi. */
  deliveryWindowEnd?: string | null;
  deliveryWindowKind?: TimeWindowKind | null;
  promisedAt?: string | null;
  /**
   * Buyurtma tayyor bo'lgan payt. Tayyor buyurtmada tayyor bo'lish muddati
   * BAJARILGAN — «muddati o'tgan» chiqmaydi. Uzatilmasa `status` dan.
   */
  readyAt?: string | null;
  status?: string | null;
  deliveredAt?: string | null;
  completedAt?: string | null;
  urgency?: DeadlineUrgency;
  source?: DeadlineSource | null;
  closedOutcome?: DeadlineClosedOutcome | null;
  /** `on_site` — muddat TASHRIF vaqti (`resolveOrderDeadline` ga uzatiladi). */
  fulfillmentMode?: string | null;
  /** Joyida yuvish: yuvuvchi yetib kelgan vaqt — tashrif bo'lib o'tgani. */
  pickedUpAt?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const resolved = resolveOrderDeadline({
    deliveryScheduledAt,
    deliveryWindowEnd,
    deliveryWindowKind,
    promisedAt,
    readyAt,
    status,
    deliveredAt,
    completedAt,
    fulfillmentMode,
    pickedUpAt,
  });
  const urgency = urgencyProp ?? resolved.urgency;
  const source = sourceProp ?? resolved.source;
  const closedOutcome = closedOutcomeProp ?? resolved.closedOutcome;

  if (closedOutcome === 'on_time' || closedOutcome === 'late') {
    const late = closedOutcome === 'late';
    // `visit` bu shoxga tushmaydi: joyida yuvishda yopilish natijasi
    // hisoblanmaydi (tashrif boshlanishi bilan ish tugashini solishtirish
    // har doim «kechikdi» berardi).
    const label = late
      ? source === 'delivery'
        ? t('orderDeadline.lateDelivery')
        : t('orderDeadline.latePromise')
      : source === 'delivery'
        ? t('orderDeadline.onTimeDelivery')
        : t('orderDeadline.onTimePromise');
    const title = late
      ? source === 'delivery'
        ? t('orderDeadline.lateDeliveryHint')
        : t('orderDeadline.latePromiseHint')
      : source === 'delivery'
        ? t('orderDeadline.onTimeDeliveryHint')
        : t('orderDeadline.onTimePromiseHint');
    const Icon = late ? AlertTriangle : CheckCircle2;

    return (
      <Badge
        variant={late ? 'danger' : 'success'}
        className={cn('max-w-full gap-1', className)}
        title={title}
      >
        <Icon className="size-3 shrink-0" />
        <span className="truncate">{label}</span>
      </Badge>
    );
  }

  if (urgency !== 'overdue' && urgency !== 'today') return null;

  const isOverdue = urgency === 'overdue';
  const Icon = isOverdue ? AlertTriangle : CalendarClock;

  const label = isOverdue
    ? source === 'visit'
      ? t('orderDeadline.overdueVisit')
      : source === 'promise'
        ? t('orderDeadline.overduePromise')
        : source === 'delivery'
          ? t('orderDeadline.overdueDelivery')
          : t('orderDeadline.overdue')
    : source === 'visit'
      ? t('orderDeadline.todayVisit')
      : source === 'promise'
        ? t('orderDeadline.todayPromise')
        : source === 'delivery'
          ? t('orderDeadline.todayDelivery')
          : t('orderDeadline.today');

  const title = isOverdue
    ? source === 'visit'
      ? t('orderDeadline.overdueVisitHint')
      : source === 'promise'
        ? t('orderDeadline.overduePromiseHint')
        : source === 'delivery'
          ? t('orderDeadline.overdueDeliveryHint')
          : undefined
    : undefined;

  return (
    <Badge
      variant={isOverdue ? 'danger' : 'warning'}
      className={cn('max-w-full gap-1', className)}
      title={title}
    >
      <Icon className="size-3 shrink-0" />
      <span className="truncate">{label}</span>
    </Badge>
  );
}
