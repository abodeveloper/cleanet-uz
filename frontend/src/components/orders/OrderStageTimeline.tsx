import { Fragment } from 'react';
import {
  Check,
  Clock,
  Droplets,
  Hourglass,
  Inbox,
  Package,
  Shirt,
  Truck,
  Undo2,
  Warehouse,
  Wind,
} from 'lucide-react';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import { surfaceInsetPanel } from '@/lib/semantic-surfaces';
import { useTranslation, useFormatDate } from '@/i18n';
import {
  buildItemStageTimeline,
  buildOrderStageModel,
  itemAfterWork,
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { LucideIcon } from 'lucide-react';

const SPINE_ICON: Record<SpineKey, LucideIcon> = {
  received: Clock,
  pickup_wait: Hourglass,
  pickup_en_route: Truck,
  pickup: Truck,
  intake_wait: Inbox,
  work: Droplets,
  storage_pending: Hourglass,
  in_storage: Warehouse,
  returned_from_delivery: Undo2,
  delivery_wait: Hourglass,
  delivery_scheduled: Clock,
  delivery_en_route: Truck,
  delivery: Truck,
  completed: Check,
};

const WORKSHOP_LABEL: Record<WorkshopKey, string> = {
  wash_queue: 'orderDetail.stageTiming.washQueue',
  wash: 'orderDetail.stageTiming.wash',
  dry: 'orderDetail.stageTiming.dry',
  extra_work: 'orderDetail.stageTiming.extraWork',
  pack_queue: 'orderDetail.stageTiming.packQueue',
  pack: 'orderDetail.stageTiming.pack',
};

const WORKSHOP_ICON: Record<WorkshopKey, LucideIcon> = {
  wash_queue: Hourglass,
  wash: Droplets,
  dry: Wind,
  extra_work: Shirt,
  pack_queue: Hourglass,
  pack: Package,
};

const ITEM_LABEL: Record<ItemStageKey, string> = WORKSHOP_LABEL;
const ITEM_ICON: Record<ItemStageKey, LucideIcon> = WORKSHOP_ICON;

function formatRange(
  startAt: string | null,
  endAt: string | null,
  formatDateTime: (iso: string) => string,
  formatBoth: (start: string, end: string) => string,
  ongoingLabel: string,
): string | null {
  if (!startAt && !endAt) return null;
  if (startAt && endAt && startAt === endAt) {
    return formatDateTime(startAt);
  }
  if (startAt && endAt) {
    return formatBoth(startAt, endAt);
  }
  if (startAt && !endAt) {
    return `${formatDateTime(startAt)} → ${ongoingLabel}`;
  }
  return endAt ? formatDateTime(endAt) : null;
}

/** Qator faqat «→» dan bo'linadi: «17-» va «dek» ikki qatorga ajralardi. */
function RangeText({ value }: { value: string }) {
  return value.split(' → ').map((part, i) => (
    <Fragment key={i}>
      {i > 0 ? ' → ' : null}
      <span className="whitespace-nowrap">{part}</span>
    </Fragment>
  ));
}

function LivePulse({ className }: { className?: string }) {
  return (
    <span
      className={cn('relative inline-flex size-2 shrink-0', className)}
      aria-hidden
    >
      <span className="absolute inset-0 rounded-full bg-amber-400 opacity-75 motion-safe:animate-ping" />
      <span className="relative inline-flex size-2 rounded-full bg-amber-500" />
    </span>
  );
}

function DurationBadge({
  minutes,
  ongoing,
  size = 'md',
}: {
  minutes: number | null;
  ongoing: boolean;
  size?: 'sm' | 'md';
}) {
  const { t } = useTranslation();
  if (minutes == null) return null;
  const time = formatDurationMinutes(minutes, t);
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-md tabular-nums font-semibold',
        size === 'sm' ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-xs',
        ongoing
          ? 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300'
          : 'bg-muted text-foreground',
      )}
      title={ongoing ? t('orderDetail.stageTiming.ongoing', { time }) : undefined}
      aria-label={ongoing ? t('orderDetail.stageTiming.ongoing', { time }) : undefined}
    >
      {ongoing ? <LivePulse /> : null}
      {time}
    </span>
  );
}

function TimelineNode({
  Icon,
  state,
  isLast,
}: {
  Icon: LucideIcon;
  state: 'done' | 'active' | 'pending';
  isLast: boolean;
}) {
  return (
    <div className="relative flex w-8 shrink-0 flex-col items-center">
      <div
        className={cn(
          'relative z-10 flex size-8 items-center justify-center rounded-full border-2',
          state === 'done' &&
            'border-primary bg-primary text-primary-foreground',
          state === 'active' &&
            'border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-400/12 dark:text-amber-300',
          state === 'pending' &&
            'border-border bg-background text-muted-foreground/50',
        )}
      >
        {state === 'active' ? (
          <span
            className="absolute inset-0 rounded-full bg-amber-400/35 motion-safe:animate-ping"
            aria-hidden
          />
        ) : null}
        {state === 'done' && Icon === Check ? (
          <Check className="relative size-3.5" strokeWidth={2.5} />
        ) : (
          <Icon className="relative size-3.5" strokeWidth={2} />
        )}
      </div>
      {!isLast ? (
        <div className="absolute top-8 bottom-0 w-0.5 bg-border" />
      ) : null}
    </div>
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
  const { formatDateTimeCompact, formatRangeCompact } = useFormatDate();
  const Icon = SPINE_ICON[stage.key];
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
    formatDateTimeCompact,
    formatRangeCompact,
    t('orderDetail.stageTiming.now'),
  );

  return (
    <li className="flex gap-3">
      <TimelineNode Icon={Icon} state={stage.state} isLast={isLast} />
      <div className={cn('min-w-0 flex-1 pt-1', isLast ? 'pb-0' : 'pb-5')}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight">
              {t(spineTimingLabelKey(stage, isOnSite, deliveryMode))}
            </p>
            {range ? (
              <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                <RangeText value={range} />
              </p>
            ) : null}
          </div>
          {!isPoint && stage.minutes != null ? (
            <DurationBadge minutes={stage.minutes} ongoing={stage.ongoing} />
          ) : null}
        </div>
      </div>
    </li>
  );
}

function WorkshopAggCard({ row }: { row: WorkshopAgg }) {
  const { t } = useTranslation();
  const Icon = WORKSHOP_ICON[row.key];
  const avg =
    row.avgMinutes != null ? formatDurationMinutes(row.avgMinutes, t) : null;
  const max =
    row.maxMinutes != null ? formatDurationMinutes(row.maxMinutes, t) : null;
  const ongoing = row.ongoingCount > 0;

  return (
    <div
      className={cn(
        'rounded-lg border px-2.5 py-2',
        ongoing
          ? 'border-amber-200/80 bg-amber-50/50 dark:border-amber-800/40 dark:bg-amber-400/8'
          : 'border-border/60 bg-background/80',
      )}
    >
      <div className="flex items-center gap-1.5 text-muted-foreground">
        {ongoing ? <LivePulse /> : null}
        <Icon className="size-3 shrink-0" />
        <span className="min-w-0 text-xs font-medium sm:truncate sm:text-[11px]">
          {t(WORKSHOP_LABEL[row.key])}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2 sm:block">
        <p
          className={cn(
            'text-sm font-semibold tabular-nums',
            ongoing && 'text-amber-800 dark:text-amber-300',
          )}
        >
          {avg ?? max ?? '—'}
        </p>
        {avg && max && avg !== max ? (
          <p className="text-[11px] text-muted-foreground sm:mt-0.5 sm:text-[10px]">
            max {max}
          </p>
        ) : null}
      </div>
    </div>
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
  const { formatDateTimeCompact, formatRangeCompact } = useFormatDate();
  const { rows, range, itemCount, cycleIndex } = segment;
  if (!rows.length && !range) return null;

  const rangeText = range
    ? formatRange(
        range.startAt,
        range.endAt,
        formatDateTimeCompact,
        formatRangeCompact,
        t('orderDetail.stageTiming.now'),
      )
    : null;

  const titleKey =
    cycleIndex > 0
      ? 'orderDetail.stageTiming.workshopCycle'
      : 'orderDetail.stageTiming.workshop';

  return (
    <li className="flex gap-3">
      <TimelineNode
        Icon={Warehouse}
        state={range?.ongoing ? 'active' : 'done'}
        isLast={isLast}
      />
      <div className={cn('min-w-0 flex-1 pt-1', isLast ? 'pb-0' : 'pb-5')}>
        <div className="overflow-hidden rounded-xl border border-border/70 bg-muted/40">
          <div className="flex items-start justify-between gap-3 px-3 py-2.5 max-sm:flex-col max-sm:gap-1.5">
            <div className="min-w-0">
              <p className="text-sm font-semibold">
                {t(titleKey, {
                  count: itemCount,
                  n: cycleIndex + 1,
                })}
              </p>
              {rangeText ? (
                <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                  <RangeText value={rangeText} />
                </p>
              ) : null}
            </div>
            {range?.minutes != null ? (
              <DurationBadge
                minutes={range.minutes}
                ongoing={range.ongoing}
              />
            ) : null}
          </div>

          {rows.length > 0 ? (
            // Telefonda bitta ustun: ikkitada «Qo‘shimcha ish» va vaqti sig'may bo'linardi.
            <div className="grid gap-1.5 border-t border-border/50 px-3 py-2.5 sm:grid-cols-3 sm:gap-2">
              {rows.map((row) => (
                <WorkshopAggCard key={row.key} row={row} />
              ))}
            </div>
          ) : null}

          {itemCount > 0 ? (
            <div className="border-t border-border/50 px-3 py-2">
              <a
                href="#order-items"
                className="text-xs font-medium text-primary hover:underline"
              >
                {t('orderDetail.stageTiming.itemsLinkHint')}{' '}
                {t('orderDetail.stageTiming.itemsLink')} →
              </a>
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function segmentKey(segment: TimelineSegment, index: number): string {
  if (segment.kind === 'workshop') {
    return `workshop-${segment.cycleIndex}-${segment.range?.startAt ?? index}`;
  }
  return `spine-${segment.stage.key}-${segment.stage.startAt ?? index}`;
}

/**
 * Buyurtma: vertikal umurtqa + sex agregati (variant B).
 */
export function OrderStageTimeline({
  order,
  className,
}: {
  order: OrderDetail;
  className?: string;
}) {
  const { t } = useTranslation();
  const model = buildOrderStageModel(order);
  if (!model.segments.length) return null;
  const isOnSite = (order.fulfillmentMode ?? 'workshop') === 'on_site';
  const deliveryMode = order.deliveryMode ?? 'driver';

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Clock className="size-4 text-primary" />
          {t('orderDetail.stageTiming.title')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ol>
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
        </ol>

        {model.total.minutes != null ? (
          <div
            className={cn(
              'mt-4 flex items-center justify-between gap-3 rounded-xl px-3 py-2.5',
              model.total.ongoing
                ? 'bg-amber-50 dark:bg-amber-400/12'
                : 'bg-primary/5',
            )}
          >
            <span className="text-sm font-medium text-muted-foreground">
              {t('orderDetail.stageTiming.total')}
            </span>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 text-base font-bold tabular-nums',
                model.total.ongoing
                  ? 'text-amber-800 dark:text-amber-300'
                  : 'text-foreground',
              )}
              title={
                model.total.ongoing
                  ? t('orderDetail.stageTiming.ongoing', {
                      time: formatDurationMinutes(model.total.minutes, t),
                    })
                  : undefined
              }
            >
              {model.total.ongoing ? <LivePulse /> : null}
              {formatDurationMinutes(model.total.minutes, t)}
            </span>
          </div>
        ) : null}
      </CardContent>
    </Card>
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
  const { formatDateTimeCompact, formatRangeCompact } = useFormatDate();
  const Icon = ITEM_ICON[stage.key];
  const range = formatRange(
    stage.startAt,
    stage.endAt,
    formatDateTimeCompact,
    formatRangeCompact,
    t('orderDetail.stageTiming.now'),
  );

  return (
    <li className="flex gap-3">
      <TimelineNode Icon={Icon} state={stage.state} isLast={isLast} />
      <div className={cn('min-w-0 flex-1 pt-1', isLast ? 'pb-0' : 'pb-5')}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight">
              {t(ITEM_LABEL[stage.key])}
            </p>
            {range ? (
              <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                <RangeText value={range} />
              </p>
            ) : null}
          </div>
          <DurationBadge minutes={stage.minutes} ongoing={stage.ongoing} />
        </div>
      </div>
    </li>
  );
}

/** Buyum bosqichlari (yuvish navbatidan qadoqlashgacha), har biri range bilan. */
export function ItemStageTimeline({
  item,
  className,
  embedded = false,
}: {
  item: ItemDetail | {
    itemStatus?: string | null;
    queuedAt?: string | null;
    washingStartedAt?: string | null;
    washedAt?: string | null;
    packagingStartedAt?: string | null;
    packagedAt?: string | null;
  };
  className?: string;
  /** Boshqa kartaning ichida — yana Card o‘ralmasin. */
  embedded?: boolean;
}) {
  const { t } = useTranslation();
  const terminal =
    item.itemStatus === 'packaged' ||
    item.itemStatus === 'completed' ||
    Boolean(item.packagedAt);
  const stages = buildItemStageTimeline(
    'activityLogs' in item ? { ...item, afterWork: itemAfterWork(item) } : item,
    {
      freezeAt: terminal ? (item.packagedAt ?? new Date().toISOString()) : null,
    },
  );
  if (!stages.length) return null;

  const body = (
    <ol>
      {stages.map((stage, i) => (
        <ItemStageRow
          key={stage.key}
          stage={stage}
          isLast={i === stages.length - 1}
        />
      ))}
    </ol>
  );

  if (embedded) {
    return (
      <section className={cn('space-y-3', className)}>
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Clock className="size-4 text-primary" />
          {t('orderDetail.stageTiming.title')}
        </h3>
        <div className={cn(surfaceInsetPanel(), 'px-3 py-2')}>{body}</div>
      </section>
    );
  }

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Clock className="size-4 text-primary" />
          {t('orderDetail.stageTiming.title')}
        </CardTitle>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
