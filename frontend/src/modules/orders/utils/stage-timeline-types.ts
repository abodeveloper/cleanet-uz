/**
 * Buyurtma bosqich vaqti — turlar va yordamchi funksiyalar.
 */

export type SpineKey =
  | 'received'
  | 'pickup_wait'
  | 'pickup_en_route'
  | 'pickup'
  | 'intake_wait'
  | 'work'
  | 'storage_pending'
  | 'in_storage'
  | 'returned_from_delivery'
  | 'delivery_wait'
  | 'delivery_scheduled'
  | 'delivery_en_route'
  | 'delivery'
  | 'completed';

export type WorkshopKey =
  | 'wash_queue'
  | 'wash'
  | 'dry'
  | 'extra_work'
  | 'pack_queue'
  | 'pack';

export type ItemStageKey = WorkshopKey;
export type StageState = 'done' | 'active' | 'pending';

export type SpineStage = {
  key: SpineKey;
  startAt: string | null;
  endAt: string | null;
  minutes: number | null;
  ongoing: boolean;
  state: StageState;
  /** Yetkazish navbati: mijoz olib ketadi vs haydovchi */
  logisticsMode?: 'driver' | 'customer';
};

export type WorkshopAgg = {
  key: WorkshopKey;
  avgMinutes: number | null;
  maxMinutes: number | null;
  doneCount: number;
  ongoingCount: number;
};

export type ItemStage = {
  key: ItemStageKey;
  startAt: string | null;
  endAt: string | null;
  minutes: number | null;
  ongoing: boolean;
  state: StageState;
};

export type TimelineSegment =
  | { kind: 'spine'; stage: SpineStage }
  | {
      kind: 'workshop';
      cycleIndex: number;
      itemCount: number;
      rows: WorkshopAgg[];
      range: {
        startAt: string | null;
        endAt: string | null;
        minutes: number | null;
        ongoing: boolean;
      } | null;
    };

export type OrderStageModel = {
  segments: TimelineSegment[];
  spine: SpineStage[];
  workshop: WorkshopAgg[];
  workshopRange: {
    startAt: string | null;
    endAt: string | null;
    minutes: number | null;
    ongoing: boolean;
  } | null;
  total: {
    startAt: string | null;
    endAt: string | null;
    minutes: number | null;
    ongoing: boolean;
  };
  itemCount: number;
};

export type TimingItem = {
  /** Buyum kodi (`35-2`) — jurnaldagi bosqich yozuvlari shu bilan bog'lanadi. */
  shortId?: string | null;
  itemStatus?: string | null;
  createdAt?: string | Date | null;
  queuedAt?: string | Date | null;
  washingStartedAt?: string | Date | null;
  washedAt?: string | Date | null;
  packagingStartedAt?: string | Date | null;
  packagedAt?: string | Date | null;
  /** «Qurigan bo'lishi mumkin» vaqti; `washedAt` ga teng — quritish vaqti yo'q. */
  dryReadyAt?: string | Date | null;
  dryingLocation?: string | null;
  /** Yuvishdan keyingi qo'shimcha ishlar («Dazmol») soni — bajarilishi kerak bo'lgani. */
  afterWorkCount?: number;
  /** Shu ishlar jurnaldan (`afterWorkFromLog`); `endAt` — hammasi tugagan payt. */
  afterWork?: { startAt: string | null; endAt: string | null } | null;
};

export type TimingActivityLog = {
  activityType?: string | null;
  /** `item_status_changed` da — qaysi buyum (`35-2`). */
  shortId?: string | null;
  toStatus?: string | null;
  createdAt?: string | Date | null;
  metadata?: Record<string, unknown> | null;
};

export type TimingOrder = {
  status?: string | null;
  fulfillmentMode?: string | null;
  deliveryMode?: string | null;
  createdAt?: string | Date | null;
  pickedUpAt?: string | Date | null;
  deliveredAt?: string | Date | null;
  completedAt?: string | Date | null;
  cancelledAt?: string | Date | null;
  pickupEnRouteAt?: string | Date | null;
  deliveryEnRouteAt?: string | Date | null;
  deliveryDriverAssignedAt?: string | Date | null;
  deliveryScheduledAt?: string | Date | null;
  storedAt?: string | Date | null;
  activityLogs?: TimingActivityLog[] | null;
  items?: TimingItem[] | null;
};

export const PRE_PICKUP = new Set(['pending', 'in_transit']);

export function toIso(value?: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  }
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export function durationMinutesBetween(
  start?: string | Date | null,
  end?: string | Date | null,
): number | null {
  const a = toIso(start);
  const b = toIso(end);
  if (!a || !b) return null;
  const ms = new Date(b).getTime() - new Date(a).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  return Math.max(0, Math.round(ms / 60_000));
}

export function minIso(values: (string | null)[]): string | null {
  const sorted = values.filter((v): v is string => Boolean(v)).sort();
  return sorted[0] ?? null;
}

export function maxIso(values: (string | null)[]): string | null {
  const sorted = values.filter((v): v is string => Boolean(v)).sort();
  return sorted.length ? sorted[sorted.length - 1]! : null;
}

export function avg(values: number[]): number | null {
  if (!values.length) return null;
  return Math.round(values.reduce((s, n) => s + n, 0) / values.length);
}

export function maxOf(values: number[]): number | null {
  if (!values.length) return null;
  return Math.max(...values);
}

export function nearEqualIso(a: string | null, b: string | null, ms = 2000): boolean {
  if (!a || !b) return false;
  return Math.abs(new Date(a).getTime() - new Date(b).getTime()) <= ms;
}

export function pushInterval(
  spine: SpineStage[],
  key: SpineKey,
  startAt: string | null,
  endAt: string | null,
  ongoing: boolean,
  clock: string,
  logisticsMode?: 'driver' | 'customer',
): void {
  if (!startAt) return;
  const end = ongoing ? clock : endAt;
  if (!ongoing && !end) return;
  const minutes = durationMinutesBetween(startAt, end);
  const zeroWait =
    (key === 'pickup_wait' ||
      key === 'delivery_wait' ||
      key === 'delivery_scheduled' ||
      key === 'delivery_en_route' ||
      key === 'intake_wait' ||
      key === 'storage_pending' ||
      key === 'in_storage') &&
    !ongoing &&
    (minutes == null || minutes < 1);
  if (zeroWait) return;
  spine.push({
    key,
    startAt,
    endAt: ongoing ? null : end,
    minutes: minutes ?? 0,
    ongoing,
    state: ongoing ? 'active' : 'done',
    ...(logisticsMode ? { logisticsMode } : {}),
  });
}

export function pushPoint(spine: SpineStage[], key: SpineKey, at: string): void {
  spine.push({
    key,
    startAt: at,
    endAt: at,
    minutes: 0,
    ongoing: false,
    state: 'done',
  });
}

type IntervalPick = {
  start: string | null;
  end: string | null;
  minutes: number;
  ongoing: boolean;
} | null;

export function pickWashQueue(
  item: TimingItem,
  now: string,
  allowOngoing: boolean,
): IntervalPick {
  const start = toIso(item.queuedAt);
  if (!start) return null;
  const endDone = toIso(item.washingStartedAt) ?? toIso(item.washedAt);
  if (endDone) {
    const minutes = durationMinutesBetween(start, endDone);
    return minutes == null
      ? null
      : { start, end: endDone, minutes, ongoing: false };
  }
  if (allowOngoing && item.itemStatus === 'queued') {
    const minutes = durationMinutesBetween(start, now);
    return minutes == null
      ? null
      : { start, end: now, minutes, ongoing: true };
  }
  return null;
}

export function pickWash(
  item: TimingItem,
  now: string,
  allowOngoing: boolean,
): IntervalPick {
  const start = toIso(item.washingStartedAt);
  if (!start) return null;
  const endDone = toIso(item.washedAt);
  if (endDone) {
    const minutes = durationMinutesBetween(start, endDone);
    return minutes == null
      ? null
      : { start, end: endDone, minutes, ongoing: false };
  }
  if (allowOngoing && item.itemStatus === 'washing') {
    const minutes = durationMinutesBetween(start, now);
    return minutes == null
      ? null
      : { start, end: now, minutes, ongoing: true };
  }
  return null;
}

/**
 * Yuvilgandan qadoqlashgacha uch xil vaqt: quriydi → qo'shimcha ish → navbat.
 * Ilgari hammasi «Qadoqlash navbati» edi: gilam 4 soat qurisa, qadoqlovchi uni
 * 4 soat kutdirgandek ko'rinardi (egasi, 2026-12-22). Quritish qoidasi —
 * serverdagi `isDryingNow`: vaqti to'lguncha yoki kimdir olguncha.
 */
function afterWash(item: TimingItem, now: string, allowOngoing: boolean) {
  const none = { dry: null, work: null, packFrom: null as string | null };
  const washed = toIso(item.washedAt);
  if (!washed) return none;
  const open = allowOngoing && item.itemStatus === 'washed';
  // Oldingi yuvishdan qolgan vaqt (qayta yuvilgan buyum) bu yuvishga tegishli emas.
  const after = (at: string | null) => (at && at >= washed ? at : null);
  const packed = after(toIso(item.packagingStartedAt)) ?? after(toIso(item.packagedAt));
  const workStart = after(item.afterWork?.startAt ?? null);
  const taken = minIso([workStart, packed]);
  const interval = (start: string, end: string, ongoing: boolean): IntervalPick => {
    const minutes = durationMinutesBetween(start, end);
    return minutes == null ? null : { start, end, minutes, ongoing };
  };

  const ready = toIso(item.dryReadyAt);
  // Vaqti yo'q, lekin joyga qo'yilgan — qachon qurishi noma'lum: olinguncha.
  const untilTaken = !(ready && ready > washed) && Boolean(item.dryingLocation?.trim());
  let dryEnd: string | null = untilTaken ? null : ready && ready > washed ? ready : washed;
  if (taken && (!dryEnd || taken < dryEnd)) dryEnd = taken;
  if (!dryEnd || dryEnd > now) {
    return open ? { ...none, dry: interval(washed, now, true) } : { ...none, packFrom: washed };
  }
  const dry = dryEnd > washed ? interval(washed, dryEnd, false) : null;

  const workEnd = item.afterWork?.endAt ?? null;
  if (workEnd && workEnd >= dryEnd) {
    return { dry, work: interval(dryEnd, workEnd, false), packFrom: workEnd };
  }
  if (!packed && (workStart || (item.afterWorkCount ?? 0) > 0)) {
    return { dry, work: open ? interval(dryEnd, now, true) : null, packFrom: null };
  }
  return { dry, work: null, packFrom: dryEnd };
}

export function pickDry(item: TimingItem, now: string, allowOngoing: boolean): IntervalPick {
  return afterWash(item, now, allowOngoing).dry;
}

export function pickExtraWork(item: TimingItem, now: string, allowOngoing: boolean): IntervalPick {
  return afterWash(item, now, allowOngoing).work;
}

export function pickPackQueue(
  item: TimingItem,
  now: string,
  allowOngoing: boolean,
): IntervalPick {
  const start = afterWash(item, now, allowOngoing).packFrom;
  if (!start) return null;
  const endDone = toIso(item.packagingStartedAt) ?? toIso(item.packagedAt);
  if (endDone) {
    const minutes = durationMinutesBetween(start, endDone);
    return minutes == null
      ? null
      : { start, end: endDone, minutes, ongoing: false };
  }
  if (allowOngoing && item.itemStatus === 'washed') {
    const minutes = durationMinutesBetween(start, now);
    return minutes == null
      ? null
      : { start, end: now, minutes, ongoing: true };
  }
  return null;
}

export function pickPack(
  item: TimingItem,
  now: string,
  allowOngoing: boolean,
): IntervalPick {
  const start = toIso(item.packagingStartedAt);
  if (!start) return null;
  const endDone = toIso(item.packagedAt);
  if (endDone) {
    const minutes = durationMinutesBetween(start, endDone);
    return minutes == null
      ? null
      : { start, end: endDone, minutes, ongoing: false };
  }
  if (allowOngoing && item.itemStatus === 'packaging') {
    const minutes = durationMinutesBetween(start, now);
    return minutes == null
      ? null
      : { start, end: now, minutes, ongoing: true };
  }
  return null;
}

export function aggregateWorkshop(
  items: TimingItem[],
  key: WorkshopKey,
  pick: (
    item: TimingItem,
    now: string,
    allowOngoing: boolean,
  ) => IntervalPick,
  clock: string,
  allowOngoing: boolean,
): WorkshopAgg {
  const done: number[] = [];
  let ongoingCount = 0;
  let ongoingMax: number | null = null;
  for (const item of items) {
    const row = pick(item, clock, allowOngoing);
    if (!row) continue;
    if (row.ongoing) {
      ongoingCount += 1;
      ongoingMax =
        ongoingMax == null ? row.minutes : Math.max(ongoingMax, row.minutes);
    } else {
      done.push(row.minutes);
    }
  }
  const maxMinutes =
    ongoingMax != null
      ? Math.max(maxOf(done) ?? 0, ongoingMax)
      : maxOf(done);
  return {
    key,
    avgMinutes: avg(done),
    maxMinutes,
    doneCount: done.length,
    ongoingCount,
  };
}

export function buildItemStageTimeline(
  item: TimingItem,
  opts?: { freezeAt?: string | Date | null },
): ItemStage[] {
  const freezeAt = toIso(opts?.freezeAt ?? null);
  const allowOngoing = !freezeAt;
  const clock = freezeAt ?? new Date().toISOString();
  const picks: { key: ItemStageKey; row: IntervalPick }[] = [
    { key: 'wash_queue', row: pickWashQueue(item, clock, allowOngoing) },
    { key: 'wash', row: pickWash(item, clock, allowOngoing) },
    { key: 'dry', row: pickDry(item, clock, allowOngoing) },
    { key: 'extra_work', row: pickExtraWork(item, clock, allowOngoing) },
    { key: 'pack_queue', row: pickPackQueue(item, clock, allowOngoing) },
    { key: 'pack', row: pickPack(item, clock, allowOngoing) },
  ];

  return picks
    .filter((p): p is { key: ItemStageKey; row: NonNullable<IntervalPick> } =>
      Boolean(p.row),
    )
    .map(({ key, row }) => ({
      key,
      startAt: row.start,
      endAt: row.ongoing ? null : row.end,
      minutes: row.minutes,
      ongoing: row.ongoing,
      state: row.ongoing ? 'active' : 'done',
    }));
}

export function spineTimingLabelKey(
  stage: SpineStage,
  isOnSite: boolean,
  deliveryMode?: string | null,
): string {
  switch (stage.key) {
    case 'received':
      return 'orderDetail.stageTiming.received';
    case 'pickup_wait':
      if (isOnSite) {
        return stage.ongoing
          ? 'orderDetail.stageTiming.visitWait'
          : 'orderDetail.stageTiming.visitWaitDone';
      }
      return stage.ongoing
        ? 'orderDetail.stageTiming.pickupWait'
        : 'orderDetail.stageTiming.pickupWaitDone';
    case 'pickup_en_route':
      return isOnSite
        ? 'orderDetail.stageTiming.visitEnRoute'
        : 'orderDetail.stageTiming.pickupEnRoute';
    case 'pickup':
      return isOnSite
        ? 'orderDetail.stageTiming.visitArrived'
        : 'orderDetail.stageTiming.pickup';
    case 'intake_wait':
      return stage.ongoing
        ? 'orderDetail.stageTiming.intakeWait'
        : 'orderDetail.stageTiming.intakeWaitDone';
    case 'work':
      return stage.ongoing
        ? 'orderDetail.stageTiming.onSiteWork'
        : 'orderDetail.stageTiming.onSiteWorkDone';
    case 'storage_pending':
      return stage.ongoing
        ? 'orderDetail.stageTiming.storagePending'
        : 'orderDetail.stageTiming.storagePendingDone';
    case 'in_storage':
      return stage.ongoing
        ? 'orderDetail.stageTiming.inStorage'
        : 'orderDetail.stageTiming.inStorageDone';
    case 'returned_from_delivery':
      return 'orderDetail.stageTiming.returnedFromDelivery';
    case 'delivery_wait': {
      const mode = stage.logisticsMode ?? deliveryMode;
      if (mode === 'customer') {
        return stage.ongoing
          ? 'orderDetail.stageTiming.customerPickupWait'
          : 'orderDetail.stageTiming.customerPickupWaitDone';
      }
      return stage.ongoing
        ? 'orderDetail.stageTiming.deliveryWait'
        : 'orderDetail.stageTiming.deliveryWaitDone';
    }
    case 'delivery_scheduled':
      return stage.ongoing
        ? 'orderDetail.stageTiming.deliveryScheduled'
        : 'orderDetail.stageTiming.deliveryScheduledDone';
    case 'delivery_en_route':
      return stage.ongoing
        ? 'orderDetail.stageTiming.deliveryEnRoute'
        : 'orderDetail.stageTiming.deliveryEnRouteDone';
    case 'delivery':
      return 'orderDetail.stageTiming.delivery';
    case 'completed':
      return 'orderDetail.stageTiming.completed';
  }
}

export function resolveFirstDeliveryScheduleAt(
  order: Pick<
    TimingOrder,
    | 'activityLogs'
    | 'deliveryDriverAssignedAt'
    | 'deliveryScheduledAt'
    | 'status'
  >,
): string | null {
  const logs = [...(order.activityLogs ?? [])].sort((a, b) =>
    String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')),
  );
  for (const log of logs) {
    if (log.activityType !== 'delivery_driver_assigned') continue;
    if (log.metadata?.isInitialSchedule === true) {
      return toIso(log.createdAt);
    }
  }
  for (const log of logs) {
    if (
      log.activityType === 'item_status_changed' &&
      log.toStatus === 'ready_for_delivery'
    ) {
      return toIso(log.createdAt);
    }
  }
  const assigned = toIso(order.deliveryDriverAssignedAt);
  if (assigned && toIso(order.deliveryScheduledAt)) {
    return assigned;
  }
  return null;
}
