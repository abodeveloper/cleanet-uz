import { useMemo, useState } from 'react';
import { Linking, View } from 'react-native';
import type { OrderActivityLog } from '@/modules/orders';
import {
  describeOrderActivity,
  formatCorrectionSnapshot,
  formatPerformer,
} from '@/modules/orders/utils/order-activity';
import { buildChangeLines } from '@/modules/orders/utils/order-changes';
import { durationMinutesBetween } from '@/modules/orders/utils/stage-timeline';
import { mediaUrl } from '~/api/client';
import { Button, EmptyState, Text } from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { activityTypeIcon } from '~/lib/activity-type-icon';
import { formatMeasureValue, formatMoney, formatSqMeterLabel } from '~/lib/format';
import { useThemeColors } from '~/theme/ThemeProvider';
import { History } from 'lucide-react-native';

const STATUS_ACTIVITY = new Set([
  'order_status_changed',
  'item_status_changed',
]);

const DEFAULT_VISIBLE = 12;

function formatMins(
  totalMins: number,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (totalMins < 1) return t('followUps.timeUntil.underMinute');
  if (totalMins < 60) {
    return t('followUps.timeUntil.mins', { n: String(totalMins) });
  }
  const totalHours = Math.floor(totalMins / 60);
  const remMins = totalMins % 60;
  if (totalMins < 24 * 60) {
    return remMins > 0
      ? t('followUps.timeUntil.hoursMin', {
          h: String(totalHours),
          m: String(remMins),
        })
      : t('followUps.timeUntil.hours', { n: String(totalHours) });
  }
  const totalDays = Math.floor(totalMins / (24 * 60));
  const remHours = totalHours % 24;
  return remHours > 0
    ? t('followUps.timeUntil.daysHours', {
        d: String(totalDays),
        h: String(remHours),
      })
    : t('followUps.timeUntil.days', { n: String(totalDays) });
}

/**
 * Buyurtma / buyum tarixi — web'dagi `OrderActivityTimeline` ning mobil ko'zgusi.
 */
export function OrderActivityTimeline({
  logs,
  initialVisible = DEFAULT_VISIBLE,
}: {
  logs: OrderActivityLog[] | undefined;
  initialVisible?: number;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { orderStatus, roles } = useLabels();
  const colors = useThemeColors();
  const [expanded, setExpanded] = useState(false);

  const ordered = useMemo(() => {
    if (!logs?.length) return [];
    return [...logs].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [logs]);

  if (!ordered.length) {
    return (
      <EmptyState icon={History} title={t('orderDetail.activity.empty')} />
    );
  }

  const limit =
    initialVisible > 0 && !expanded ? initialVisible : ordered.length;
  const visible = ordered.slice(0, limit);
  const hiddenCount = ordered.length - visible.length;

  return (
    <View className="gap-2 px-4 py-2">
      {visible.map((log, index) => {
        const Icon = activityTypeIcon(log.activityType);
        const isLast = index === visible.length - 1 && hiddenCount === 0;
        const older = ordered[index + 1];
        const dwell =
          older &&
          STATUS_ACTIVITY.has(log.activityType) &&
          STATUS_ACTIVITY.has(older.activityType)
            ? durationMinutesBetween(older.createdAt, log.createdAt)
            : null;
        const meta = log.metadata ?? {};
        const changes = buildChangeLines(log.metadata, t, formatDateTime);

        const notes: string[] = [];
        if (
          log.activityType === 'order_item_corrected' &&
          meta.before != null &&
          meta.after != null
        ) {
          notes.push(
            t('orderDetail.activity.correctionDetail', {
              before: formatCorrectionSnapshot(
                meta.before as Record<string, unknown>,
                t,
              ),
              after: formatCorrectionSnapshot(
                meta.after as Record<string, unknown>,
                t,
              ),
            }),
          );
        }
        if (log.activityType === 'order_item_corrected' && meta.note) {
          notes.push(
            `${t('orderDetail.correction.reason')}: ${String(meta.note)}`,
          );
        }
        if (log.activityType === 'washer_joined' && meta.washerCount != null) {
          notes.push(
            t('orderDetail.activity.washerCountNote', {
              count: Number(meta.washerCount),
            }),
          );
        }
        if (log.activityType === 'item_status_changed') {
          if (meta.unitPrice != null) {
            notes.push(
              t('orderDetail.activity.priceNote', {
                price: formatMoney(String(meta.unitPrice)),
              }),
            );
          }
          if (meta.area != null || meta.width != null) {
            const measure =
              meta.width != null && meta.length != null
                ? formatSqMeterLabel({
                    width: meta.width as string | number,
                    length: meta.length as string | number,
                    area: meta.area as string | number | null | undefined,
                  }) || '—'
                : (() => {
                    const area = formatMeasureValue(
                      meta.area as string | number | undefined,
                    );
                    return area ? `${area} m²` : '—';
                  })();
            notes.push(t('orderDetail.activity.measureNote', { measure }));
          }
          if (meta.rackNumber != null && String(meta.rackNumber) !== '') {
            notes.push(
              t('orderDetail.activity.rackNote', {
                rack: String(meta.rackNumber),
              }),
            );
          }
        }

        const evidence =
          log.activityType === 'item_status_changed' && meta.evidenceUrl != null
            ? mediaUrl(String(meta.evidenceUrl))
            : null;

        return (
          <View key={log.id} className="flex-row gap-3">
            <View className="items-center">
              <View className="h-7 w-7 items-center justify-center rounded-full border border-border bg-background">
                <Icon size={12} color={colors.mutedForeground} />
              </View>
              {!isLast ? <View className="w-px flex-1 bg-border" /> : null}
            </View>

            <View className={isLast ? 'flex-1 pb-1' : 'flex-1 pb-3.5'}>
              <Text variant="caption" tone="muted">
                {formatDateTime(log.createdAt)}
                {dwell != null && dwell > 0
                  ? ` · ${t('orderDetail.stageTiming.dwell', {
                      time: formatMins(dwell, t),
                    })}`
                  : ''}
              </Text>
              <Text variant="bodyStrong" className="mt-0.5">
                {describeOrderActivity(log, t, orderStatus)}
              </Text>
              <Text variant="caption" tone="muted" className="mt-0.5">
                {formatPerformer(log, t, roles)}
              </Text>

              {changes.map((line) => (
                <View
                  key={line.field}
                  className="mt-1 flex-row flex-wrap items-center gap-1"
                >
                  <Text variant="caption" className="font-semibold">
                    {line.label}:
                  </Text>
                  <Text variant="caption" tone="muted" className="line-through">
                    {line.from}
                  </Text>
                  <Text variant="caption" tone="muted">
                    →
                  </Text>
                  <Text variant="caption">{line.to}</Text>
                </View>
              ))}

              {notes.map((note) => (
                <Text key={note} variant="caption" tone="muted" className="mt-1">
                  {note}
                </Text>
              ))}

              {evidence ? (
                <View className="mt-1 items-start">
                  <Button
                    label={t('orderDetail.activity.evidenceLink')}
                    variant="ghost"
                    size="sm"
                    onPress={() => void Linking.openURL(evidence)}
                  />
                </View>
              ) : null}
            </View>
          </View>
        );
      })}

      {hiddenCount > 0 ? (
        <Button
          label={t('orderDetail.stageTiming.showMore', { count: hiddenCount })}
          variant="ghost"
          size="sm"
          onPress={() => setExpanded(true)}
        />
      ) : null}
      {expanded && initialVisible > 0 && ordered.length > initialVisible ? (
        <Button
          label={t('orderDetail.stageTiming.showLess')}
          variant="ghost"
          size="sm"
          onPress={() => setExpanded(false)}
        />
      ) : null}
    </View>
  );
}
