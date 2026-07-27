import {
  Banknote,
  CheckCircle2,
  CircleDot,
  HandCoins,
  History,
  MapPin,
  Package,
  Pencil,
  Plus,
  Split,
  Trash2,
  Truck,
  User,
  UserMinus,
  UserPlus,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { OrderActivityLog } from '@/modules/orders';
import {
  describeOrderActivity,
  formatPerformer,
  formatCorrectionSnapshot,
} from '@/modules/orders/utils/order-activity';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { mediaUrl } from '@/lib/media-url';
import { formatMoney, formatMeasureValue, formatSqMeterLabel, cn } from '@/lib/utils';

export function activityTypeIcon(type: string): LucideIcon {
  switch (type) {
    case 'order_created':
      return Plus;
    case 'pickup_driver_assigned':
    case 'delivery_driver_assigned':
    case 'delivery_started':
      return Truck;
    case 'en_route_confirmed':
      return MapPin;
    case 'order_items_added':
    case 'pickup_items_recorded':
      return Package;
    case 'item_status_changed':
      return CircleDot;
    case 'washer_joined':
    case 'washer_join_requested':
    case 'packager_joined':
    case 'packager_join_requested':
      return UserPlus;
    case 'washer_removed':
    case 'packager_removed':
      return UserMinus;
    case 'order_claimed':
      return User;
    case 'order_split':
      return Split;
    case 'payment_received':
    case 'debt_repaid':
    case 'payment_collected_by_driver':
      return Banknote;
    case 'amount_waived':
      return HandCoins;
    case 'payment_handover_confirmed':
      return Wallet;
    case 'delivery_completed':
    case 'order_closed':
      return CheckCircle2;
    case 'order_item_corrected':
    case 'order_updated':
      return Pencil;
    case 'order_item_removed':
      return Trash2;
    default:
      return History;
  }
}

interface OrderActivityTimelineProps {
  logs: OrderActivityLog[] | undefined;
}

export function OrderActivityTimeline({ logs }: OrderActivityTimelineProps) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { orderStatus, roles } = useLabels();

  if (!logs?.length) {
    return (
      <p className="text-sm text-muted-foreground">
        {t('orderDetail.activity.empty')}
      </p>
    );
  }

  return (
    <ol className="space-y-0">
      {logs.map((log, i) => {
        const Icon = activityTypeIcon(log.activityType);
        const isLast = i === logs.length - 1;
        return (
          <li key={log.id} className="relative flex gap-4">
            {!isLast && (
              <div className="absolute left-[15px] top-8 bottom-0 w-0.5 bg-border" />
            )}
            <div className="relative z-10 mt-1 flex size-8 shrink-0 items-center justify-center rounded-full border bg-background">
              <Icon className="size-3.5 text-muted-foreground" />
            </div>
            <div className={cn('flex-1 pb-5', isLast && 'pb-0')}>
              <p className="text-xs text-muted-foreground">
                {formatDateTime(log.createdAt)}
              </p>
              <p className="mt-0.5 text-sm font-medium">
                {describeOrderActivity(log, t, orderStatus)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {formatPerformer(log, t, roles)}
              </p>
              {log.activityType === 'order_item_corrected' &&
                log.metadata?.before != null &&
                log.metadata?.after != null && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t('orderDetail.activity.correctionDetail', {
                      before: formatCorrectionSnapshot(
                        log.metadata.before as Record<string, unknown>,
                      ),
                      after: formatCorrectionSnapshot(
                        log.metadata.after as Record<string, unknown>,
                      ),
                    })}
                  </p>
                )}
              {log.activityType === 'order_item_corrected' &&
                log.metadata?.note != null &&
                String(log.metadata.note) !== '' && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t('orderDetail.correction.reason')}:{' '}
                    {String(log.metadata.note)}
                  </p>
                )}
              {log.activityType === 'washer_joined' &&
                log.metadata?.washerCount != null && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t('orderDetail.activity.washerCountNote', {
                      count: Number(log.metadata.washerCount),
                    })}
                  </p>
                )}
              {log.activityType === 'item_status_changed' &&
                log.metadata?.unitPrice != null && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t('orderDetail.activity.priceNote', {
                      price: formatMoney(String(log.metadata.unitPrice)),
                    })}
                  </p>
                )}
              {log.activityType === 'item_status_changed' &&
                (log.metadata?.area != null || log.metadata?.width != null) && (
                  <p className="mt-1 text-xs text-muted-foreground">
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
                        return area ? `${area} m²` : '—';
                      })(),
                    })}
                  </p>
                )}
              {log.activityType === 'item_status_changed' &&
                log.metadata?.rackNumber != null &&
                String(log.metadata.rackNumber) !== '' && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t('orderDetail.activity.rackNote', {
                      rack: String(log.metadata.rackNumber),
                    })}
                  </p>
                )}
              {log.activityType === 'item_status_changed' &&
                log.metadata?.evidenceUrl != null && (
                  <p className="mt-1 text-xs">
                    <a
                      href={mediaUrl(String(log.metadata.evidenceUrl)) ?? '#'}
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
  );
}
