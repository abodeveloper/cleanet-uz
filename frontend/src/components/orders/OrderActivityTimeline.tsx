import { useMemo, useState } from 'react';
import type { OrderActivityLog } from '@/modules/orders';
import {
  describeOrderActivity,
  formatPerformer,
  formatCorrectionSnapshot,
} from '@/modules/orders/utils/order-activity';
import { buildChangeLines } from '@/modules/orders/utils/order-changes';
import {
  durationMinutesBetween,
} from '@/modules/orders/utils/stage-timeline';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { activityTypeIcon } from './activity-type-icon';
import { mediaUrl } from '@/lib/media-url';
import { formatMoney, formatMeasureValue, formatSqMeterLabel, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

const STATUS_ACTIVITY = new Set([
  'order_status_changed',
  'item_status_changed',
]);

const DEFAULT_VISIBLE = 12;

interface OrderActivityTimelineProps {
  logs: OrderActivityLog[] | undefined;
  /** Buyum sahifasida zichroq ko'rinish. */
  compact?: boolean;
  /** Boshida nechta yozuv (0 = hammasi). */
  initialVisible?: number;
}

function dwellMinutes(
  newer: OrderActivityLog,
  older: OrderActivityLog | undefined,
): number | null {
  if (!older || !STATUS_ACTIVITY.has(newer.activityType)) return null;
  if (!STATUS_ACTIVITY.has(older.activityType)) return null;
  return durationMinutesBetween(older.createdAt, newer.createdAt);
}

export function OrderActivityTimeline({
  logs,
  compact = false,
  initialVisible = DEFAULT_VISIBLE,
}: OrderActivityTimelineProps) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { orderStatus, roles, serviceUnits } = useLabels();
  const [expanded, setExpanded] = useState(false);

  const ordered = useMemo(() => {
    if (!logs?.length) return [];
    // API odatda yangidan eskiga; baribir tartiblaymiz.
    return [...logs].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [logs]);

  if (!ordered.length) {
    return (
      <p className="text-sm text-muted-foreground">
        {t('orderDetail.activity.empty')}
      </p>
    );
  }

  const limit =
    initialVisible > 0 && !expanded ? initialVisible : ordered.length;
  const visible = ordered.slice(0, limit);
  const hiddenCount = ordered.length - visible.length;

  return (
    <div className="space-y-2">
      <ol className="space-y-0">
        {visible.map((log, i) => {
          const Icon = activityTypeIcon(log.activityType);
          const isLast = i === visible.length - 1 && hiddenCount === 0;
          const older = ordered[i + 1];
          const dwell = dwellMinutes(log, older);
          return (
            <li key={log.id} className="relative flex gap-3">
              {!isLast && (
                <div
                  className={cn(
                    'absolute left-[11px] top-7 bottom-0 w-px bg-border',
                    compact && 'left-[9px] top-6',
                  )}
                />
              )}
              <div
                className={cn(
                  'relative z-10 mt-0.5 flex shrink-0 items-center justify-center rounded-full border bg-background',
                  compact ? 'size-5' : 'size-6',
                )}
              >
                <Icon
                  className={cn(
                    'text-muted-foreground',
                    compact ? 'size-2.5' : 'size-3',
                  )}
                />
              </div>
              <div className={cn('min-w-0 flex-1', isLast ? 'pb-0' : 'pb-3')}>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <p className="text-[11px] tabular-nums text-muted-foreground">
                    {formatDateTime(log.createdAt)}
                  </p>
                  {dwell != null && dwell > 0 ? (
                    <p className="text-[11px] text-muted-foreground/80">
                      · {t('orderDetail.stageTiming.dwell', {
                        time: formatDurationMinutes(dwell, t),
                      })}
                    </p>
                  ) : null}
                </div>
                <p
                  className={cn(
                    'mt-0.5 font-medium leading-snug',
                    compact ? 'text-xs' : 'text-sm',
                  )}
                >
                  {describeOrderActivity(log, t, orderStatus)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {formatPerformer(log, t, roles)}
                </p>
                {buildChangeLines(log.metadata, t, formatDateTime).map(
                  (line) => (
                    <p
                      key={line.field}
                      className="mt-1 text-[11px] text-muted-foreground"
                    >
                      <span className="font-medium text-foreground/80">
                        {line.label}:
                      </span>{' '}
                      <span className="line-through opacity-70">
                        {line.from}
                      </span>
                      {' → '}
                      <span className="text-foreground">{line.to}</span>
                    </p>
                  ),
                )}
                {log.activityType === 'order_item_corrected' &&
                  log.metadata?.before != null &&
                  log.metadata?.after != null && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {t('orderDetail.activity.correctionDetail', {
                        before: formatCorrectionSnapshot(
                          log.metadata.before as Record<string, unknown>,
                          t,
                        ),
                        after: formatCorrectionSnapshot(
                          log.metadata.after as Record<string, unknown>,
                          t,
                        ),
                      })}
                    </p>
                  )}
                {log.activityType === 'order_item_corrected' &&
                  log.metadata?.note != null &&
                  String(log.metadata.note) !== '' && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {t('orderDetail.correction.reason')}:{' '}
                      {String(log.metadata.note)}
                    </p>
                  )}
                {log.activityType === 'washer_joined' &&
                  log.metadata?.washerCount != null && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {t('orderDetail.activity.washerCountNote', {
                        count: Number(log.metadata.washerCount),
                      })}
                    </p>
                  )}
                {log.activityType === 'item_status_changed' &&
                  log.metadata?.unitPrice != null && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {t('orderDetail.activity.priceNote', {
                        price: formatMoney(String(log.metadata.unitPrice)),
                      })}
                    </p>
                  )}
                {log.activityType === 'item_status_changed' &&
                  (log.metadata?.area != null ||
                    log.metadata?.width != null) && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {t('orderDetail.activity.measureNote', {
                        measure: (() => {
                          if (
                            log.metadata?.width != null &&
                            log.metadata?.length != null
                          ) {
                            return (
                              formatSqMeterLabel({
                                width: log.metadata.width as string | number,
                                length: log.metadata.length as string | number,
                                area: log.metadata.area as
                                  | string
                                  | number
                                  | null
                                  | undefined,
                              }) || '—'
                            );
                          }
                          const area = formatMeasureValue(
                            log.metadata?.area as string | number | undefined,
                          );
                          // kg buyumda vazn ham `area` da turadi — «2 m²» bo'lib chiqardi.
                          const unit = log.metadata?.unitType === 'kg' ? serviceUnits.kg : 'm²';
                          return area ? `${area} ${unit}` : '—';
                        })(),
                      })}
                    </p>
                  )}
                {log.activityType === 'item_status_changed' &&
                  log.metadata?.rackNumber != null &&
                  String(log.metadata.rackNumber) !== '' && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {t('orderDetail.activity.rackNote', {
                        rack: String(log.metadata.rackNumber),
                      })}
                    </p>
                  )}
                {log.activityType === 'item_status_changed' &&
                  log.metadata?.evidenceUrl != null && (
                    <p className="mt-1 text-[11px]">
                      <a
                        href={
                          mediaUrl(String(log.metadata.evidenceUrl)) ?? '#'
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-primary hover:underline"
                      >
                        {t('orderDetail.activity.evidenceLink')}
                      </a>
                    </p>
                  )}
              </div>
            </li>
          );
        })}
      </ol>
      {hiddenCount > 0 ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 px-2 text-xs"
          onClick={() => setExpanded(true)}
        >
          {t('orderDetail.stageTiming.showMore', { count: hiddenCount })}
        </Button>
      ) : null}
      {expanded && initialVisible > 0 && ordered.length > initialVisible ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 px-2 text-xs"
          onClick={() => setExpanded(false)}
        >
          {t('orderDetail.stageTiming.showLess')}
        </Button>
      ) : null}
    </div>
  );
}
