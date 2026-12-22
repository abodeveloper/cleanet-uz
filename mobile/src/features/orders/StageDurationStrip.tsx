import {
  Check,
  Clock,
  Droplets,
  Hourglass,
  Inbox,
  Package,
  Truck,
  Undo2,
  Warehouse,
} from 'lucide-react-native';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import {
  buildItemStageTimeline,
  buildOrderStageModel,
  spineTimingLabelKey,
  type ItemStage,
  type ItemStageKey,
  type SpineKey,
  type SpineStage,
  type TimelineSegment,
  type WorkshopAgg,
  type WorkshopKey,
} from '@/modules/orders/utils/stage-timeline';
import type { ItemDetail, OrderDetail } from '@/modules/orders';
import { Text } from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

const WORKSHOP_LABEL: Record<WorkshopKey, string> = {
  wash_queue: 'orderDetail.stageTiming.washQueue',
  wash: 'orderDetail.stageTiming.wash',
  dry: 'orderDetail.stageTiming.dry',
  extra_work: 'orderDetail.stageTiming.extraWork',
  pack_queue: 'orderDetail.stageTiming.packQueue',
  pack: 'orderDetail.stageTiming.pack',
};

const ITEM_LABEL: Record<ItemStageKey, string> = WORKSHOP_LABEL;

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

function formatRange(
  startAt: string | null,
  endAt: string | null,
  formatDateTime: (iso: string) => string,
  nowLabel: string,
): string | null {
  if (!startAt && !endAt) return null;
  if (startAt && endAt && startAt === endAt) return formatDateTime(startAt);
  if (startAt && endAt) {
    return `${formatDateTime(startAt)} → ${formatDateTime(endAt)}`;
  }
  if (startAt && !endAt) return `${formatDateTime(startAt)} → ${nowLabel}`;
  return endAt ? formatDateTime(endAt) : null;
}

function LivePulse() {
  const colors = useThemeColors();
  const ping = useSharedValue(0);

  useEffect(() => {
    ping.value = withRepeat(
      withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }),
      -1,
      false,
    );
  }, [ping]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + ping.value * 1.15 }],
    opacity: 0.55 * (1 - ping.value),
  }));

  return (
    <View className="h-2 w-2 items-center justify-center" accessibilityElementsHidden>
      <Animated.View
        style={[
          ringStyle,
          {
            position: 'absolute',
            height: 8,
            width: 8,
            borderRadius: 999,
            backgroundColor: colors.warning,
          },
        ]}
      />
      <View
        style={{ backgroundColor: colors.warning }}
        className="h-2 w-2 rounded-full"
      />
    </View>
  );
}

function DurationPill({
  minutes,
  ongoing,
}: {
  minutes: number | null;
  ongoing: boolean;
}) {
  const { t } = useTranslation();
  if (minutes == null) return null;
  const time = formatMins(minutes, t);
  return (
    <View
      className={`flex-row items-center gap-1.5 rounded-md px-2 py-0.5 ${
        ongoing ? 'bg-amber-100 dark:bg-amber-950/40' : 'bg-muted'
      }`}
    >
      {ongoing ? <LivePulse /> : null}
      <Text
        variant="caption"
        className="font-semibold"
        tone={ongoing ? 'warning' : 'default'}
        accessibilityLabel={
          ongoing ? t('orderDetail.stageTiming.ongoing', { time }) : time
        }
      >
        {time}
      </Text>
    </View>
  );
}

function spineIcon(key: SpineKey) {
  switch (key) {
    case 'received':
      return Clock;
    case 'pickup_wait':
    case 'delivery_wait':
    case 'storage_pending':
      return Hourglass;
    case 'delivery_scheduled':
      return Clock;
    case 'intake_wait':
      return Inbox;
    case 'pickup_en_route':
    case 'pickup':
    case 'delivery_en_route':
    case 'delivery':
      return Truck;
    case 'work':
      return Droplets;
    case 'in_storage':
      return Warehouse;
    case 'returned_from_delivery':
      return Undo2;
    case 'completed':
      return Check;
  }
}

function workshopIcon(key: WorkshopKey) {
  switch (key) {
    case 'wash_queue':
    case 'dry':
    case 'pack_queue':
      return Hourglass;
    case 'wash':
      return Droplets;
    case 'extra_work':
    case 'pack':
      return Package;
  }
}

function Node({
  Icon,
  state,
  isLast,
}: {
  Icon: typeof Clock;
  state: 'done' | 'active' | 'pending';
  isLast: boolean;
}) {
  const colors = useThemeColors();
  const bg =
    state === 'done'
      ? colors.primary
      : state === 'active'
        ? colors.warning
        : colors.card;
  const fg =
    state === 'pending' ? colors.mutedForeground : colors.primaryForeground;

  return (
    <View className="w-8 items-center">
      <View
        style={{
          backgroundColor: bg,
          borderColor:
            state === 'pending'
              ? colors.border
              : state === 'active'
                ? colors.warning
                : colors.primary,
        }}
        className="h-8 w-8 items-center justify-center rounded-full border-2"
      >
        <Icon
          size={14}
          color={state === 'pending' ? colors.mutedForeground : fg}
          strokeWidth={2.25}
        />
      </View>
      {!isLast ? (
        <View
          style={{ backgroundColor: colors.border }}
          className="mt-1 w-0.5 flex-1 min-h-[20px]"
        />
      ) : null}
    </View>
  );
}

function SpineRow({
  stage,
  isLast,
  isOnSite,
  deliveryMode,
}: {
  stage: SpineStage;
  isLast: boolean;
  isOnSite: boolean;
  deliveryMode?: string | null;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const Icon = spineIcon(stage.key);
  const isPoint =
    stage.key === 'received' ||
    stage.key === 'completed' ||
    stage.key === 'delivery' ||
    stage.key === 'returned_from_delivery' ||
    (stage.startAt != null &&
      stage.endAt != null &&
      stage.startAt === stage.endAt);
  const range = formatRange(
    stage.startAt,
    stage.endAt,
    formatDateTime,
    t('orderDetail.stageTiming.now'),
  );

  return (
    <View className="flex-row gap-3">
      <Node Icon={Icon} state={stage.state} isLast={isLast} />
      <View className={`min-w-0 flex-1 pt-1 ${isLast ? 'pb-0' : 'pb-4'}`}>
        <View className="flex-row items-start justify-between gap-2">
          <View className="min-w-0 flex-1 gap-0.5">
            <Text variant="bodyStrong">
              {t(spineTimingLabelKey(stage, isOnSite, deliveryMode))}
            </Text>
            {range ? (
              <Text variant="caption" tone="muted">
                {range}
              </Text>
            ) : null}
          </View>
          {!isPoint && stage.minutes != null && stage.minutes > 0 ? (
            <DurationPill minutes={stage.minutes} ongoing={stage.ongoing} />
          ) : null}
        </View>
      </View>
    </View>
  );
}

function WorkshopAggCard({ row }: { row: WorkshopAgg }) {
  const { t } = useTranslation();
  const Icon = workshopIcon(row.key);
  const colors = useThemeColors();
  const avg = row.avgMinutes != null ? formatMins(row.avgMinutes, t) : null;
  const max = row.maxMinutes != null ? formatMins(row.maxMinutes, t) : null;
  const ongoing = row.ongoingCount > 0;

  return (
    <View
      className={`min-w-[45%] flex-1 rounded-xl border px-2.5 py-2 ${
        ongoing ? 'border-amber-300/70 bg-amber-50/60' : 'border-border bg-card'
      }`}
    >
      <View className="flex-row items-center gap-1">
        {ongoing ? <LivePulse /> : null}
        <Icon size={12} color={colors.mutedForeground} />
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {t(WORKSHOP_LABEL[row.key])}
        </Text>
      </View>
      <Text
        variant="bodyStrong"
        className="mt-1"
        tone={ongoing ? 'warning' : 'default'}
      >
        {avg ?? max ?? '—'}
      </Text>
      {avg && max && avg !== max ? (
        <Text variant="caption" tone="muted">
          max {max}
        </Text>
      ) : null}
    </View>
  );
}

function WorkshopBlock({
  segment,
  isLast,
}: {
  segment: Extract<TimelineSegment, { kind: 'workshop' }>;
  isLast: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { rows, range, itemCount, cycleIndex } = segment;
  if (!rows.length && !range) return null;

  const rangeText = range
    ? formatRange(
        range.startAt,
        range.endAt,
        formatDateTime,
        t('orderDetail.stageTiming.now'),
      )
    : null;

  const titleKey =
    cycleIndex > 0
      ? 'orderDetail.stageTiming.workshopCycle'
      : 'orderDetail.stageTiming.workshop';

  return (
    <View className="flex-row gap-3">
      <Node
        Icon={Warehouse}
        state={range?.ongoing ? 'active' : 'done'}
        isLast={isLast}
      />
      <View className={`min-w-0 flex-1 pt-1 ${isLast ? 'pb-0' : 'pb-4'}`}>
        <View className="overflow-hidden rounded-2xl border border-border bg-muted/40">
          <View className="flex-row items-start justify-between gap-2 px-3 py-2.5">
            <View className="min-w-0 flex-1 gap-0.5">
              <Text variant="bodyStrong">
                {t(titleKey, {
                  count: itemCount,
                  n: cycleIndex + 1,
                })}
              </Text>
              {rangeText ? (
                <Text variant="caption" tone="muted">
                  {rangeText}
                </Text>
              ) : null}
            </View>
            {range?.minutes != null ? (
              <DurationPill
                minutes={range.minutes}
                ongoing={range.ongoing}
              />
            ) : null}
          </View>
          {rows.length > 0 ? (
            <View className="flex-row flex-wrap gap-2 border-t border-border px-3 py-2.5">
              {rows.map((row) => (
                <WorkshopAggCard key={row.key} row={row} />
              ))}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function segmentKey(segment: TimelineSegment, index: number): string {
  if (segment.kind === 'workshop') {
    return `workshop-${segment.cycleIndex}-${segment.range?.startAt ?? index}`;
  }
  return `spine-${segment.stage.key}-${segment.stage.startAt ?? index}`;
}

export function OrderStageDurationStrip({
  order,
  framed = true,
}: {
  order: OrderDetail;
  framed?: boolean;
}) {
  const { t } = useTranslation();
  const model = buildOrderStageModel(order);
  if (!model.segments.length) return null;
  const isOnSite = (order.fulfillmentMode ?? 'workshop') === 'on_site';
  const deliveryMode = order.deliveryMode ?? 'driver';

  const body = (
    <>
      {framed ? (
        <Text variant="caption" tone="muted">
          {t('orderDetail.stageTiming.title')}
        </Text>
      ) : null}
      <View>
        {model.segments.map((segment, i) => {
          const isLast = i === model.segments.length - 1;
          if (segment.kind === 'workshop') {
            return (
              <WorkshopBlock
                key={segmentKey(segment, i)}
                segment={segment}
                isLast={isLast}
              />
            );
          }
          return (
            <SpineRow
              key={segmentKey(segment, i)}
              stage={segment.stage}
              isLast={isLast}
              isOnSite={isOnSite}
              deliveryMode={deliveryMode}
            />
          );
        })}
      </View>
      {model.total.minutes != null ? (
        <View
          className={`mt-4 flex-row items-center justify-between rounded-xl px-3 py-2.5 ${
            model.total.ongoing ? 'bg-amber-50' : 'bg-primary/5'
          }`}
        >
          <Text variant="body" tone="muted">
            {t('orderDetail.stageTiming.total')}
          </Text>
          <View className="flex-row items-center gap-1.5">
            {model.total.ongoing ? <LivePulse /> : null}
            <Text
              variant="bodyStrong"
              tone={model.total.ongoing ? 'warning' : 'default'}
              accessibilityLabel={
                model.total.ongoing
                  ? t('orderDetail.stageTiming.ongoing', {
                      time: formatMins(model.total.minutes, t),
                    })
                  : formatMins(model.total.minutes, t)
              }
            >
              {formatMins(model.total.minutes, t)}
            </Text>
          </View>
        </View>
      ) : null}
    </>
  );

  if (!framed) {
    return <View className="gap-2">{body}</View>;
  }

  return (
    <View className="gap-2 rounded-2xl border border-border bg-card px-3 py-3">
      {body}
    </View>
  );
}

function ItemStageRow({
  stage,
  isLast,
}: {
  stage: ItemStage;
  isLast: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const Icon = workshopIcon(stage.key);
  const range = formatRange(
    stage.startAt,
    stage.endAt,
    formatDateTime,
    t('orderDetail.stageTiming.now'),
  );

  return (
    <View className="flex-row gap-3">
      <Node Icon={Icon} state={stage.state} isLast={isLast} />
      <View className={`min-w-0 flex-1 pt-1 ${isLast ? 'pb-0' : 'pb-4'}`}>
        <View className="flex-row items-start justify-between gap-2">
          <View className="min-w-0 flex-1 gap-0.5">
            <Text variant="bodyStrong">{t(ITEM_LABEL[stage.key])}</Text>
            {range ? (
              <Text variant="caption" tone="muted">
                {range}
              </Text>
            ) : null}
          </View>
          <DurationPill minutes={stage.minutes} ongoing={stage.ongoing} />
        </View>
      </View>
    </View>
  );
}

export function ItemStageDurationStrip({
  item,
  framed = true,
}: {
  item: ItemDetail;
  framed?: boolean;
}) {
  const { t } = useTranslation();
  const stages = buildItemStageTimeline(item);
  if (!stages.length) return null;

  const body = (
    <>
      {framed ? (
        <Text variant="caption" tone="muted">
          {t('orderDetail.stageTiming.title')}
        </Text>
      ) : null}
      {stages.map((stage, i) => (
        <ItemStageRow
          key={stage.key}
          stage={stage}
          isLast={i === stages.length - 1}
        />
      ))}
    </>
  );

  if (!framed) {
    return <View className="gap-1">{body}</View>;
  }

  return (
    <View className="gap-1 rounded-2xl border border-border bg-card px-3 py-3">
      {body}
    </View>
  );
}
