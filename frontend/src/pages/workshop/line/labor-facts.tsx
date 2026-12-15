import { DeadlineBadge } from '@/components/orders/DeadlineBadge';
import { formatDurationMinutes } from '@/lib/stage-duration';
import type { QueueItem } from '@/modules/orders';
import { collectItemPhysicalLocations } from '@/modules/orders/utils/physical-locations';
import { dryingState } from '@/pages/tasks/drying-state';
import { formatItemMeasure } from '@/pages/tasks/task-card.utils';
import { OrderBadges, RewashBadge, WorkLogBadge } from '@/pages/tasks/taskCardParts';
import type { LineItemFacts } from './LineRows';

type T = (key: string, params?: Record<string, string | number>) => string;

/** Navbatdagi buyumdan qatorda ko'rinadigan ma'lumot. */
export function laborFacts(item: QueueItem, t: T): LineItemFacts {
  const history = Boolean(item.workLogStatus);
  // Quriyotgan buyum navbatda turadi: olishdan oldin ko'rinib tursin.
  const drying = !history && item.itemStatus === 'washed' ? dryingState(item.washedAt, item.dryReadyAt, Date.now()) : null;
  return {
    orderId: item.orderId,
    orderNumber: item.orderNumber,
    shortId: item.shortId,
    name: item.itemName || item.serviceName,
    kind: item.itemKind,
    size: formatItemMeasure(item, t),
    customer: item.customerFullName,
    place: collectItemPhysicalLocations(item, { itemStatus: item.itemStatus }).find((p) => p.current)?.value,
    badges: (
      <>
        {item.workLogStatus === 'returned' ? <WorkLogBadge status="returned" /> : null}
        {!history && item.isRewash ? <RewashBadge itemStatus={item.itemStatus} /> : null}
        {history ? null : (
          <>
            <OrderBadges
              orderType={item.orderType}
              isUrgent={item.orderIsUrgent}
              reason={item.orderUrgentReason}
              status={item.itemStatus}
            />
            <DeadlineBadge promisedAt={item.orderPromisedAt} />
          </>
        )}
      </>
    ),
    note:
      !history && (item.orderNotes || drying || item.defectNote) ? (
        <>
          {drying ? (
            <p className={drying.ready ? 'text-success' : 'text-muted-foreground'}>
              {t(drying.ready ? 'tasks.drying.ready' : 'tasks.drying.drying')}
              {' · '}
              {t('tasks.drying.passed', { time: formatDurationMinutes(drying.passed, t) })}
            </p>
          ) : null}
          {item.defectNote ? (
            <p className="text-amber-700 dark:text-amber-400">
              {t('linePage.defect')}: {item.defectNote}
            </p>
          ) : null}
          {item.orderNotes ? <p>{item.orderNotes}</p> : null}
        </>
      ) : null,
  };
}
