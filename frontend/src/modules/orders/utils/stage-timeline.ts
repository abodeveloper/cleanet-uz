/**
 * Buyurtma umurtqasi (range) + sex agregati (o'rtacha/max).
 * Timestamp ustunlaridan — activity log emas.
 *
 * Logistika holatga bog'liq:
 * - Kutish (pending) ≠ olib kelindi. «Olib kelindi» faqat pickedUpAt bor bo'lsa.
 * - Yo'lda (in_transit) alohida qator.
 * - Yetkazish navbati faqat tayyor holatlarda «hozir».
 */

export type SpineKey =
  | 'received'
  | 'pickup_wait'
  | 'pickup_en_route'
  | 'pickup'
  | 'delivery_wait'
  | 'delivery'
  | 'completed';

export type WorkshopKey =
  | 'wash_queue'
  | 'wash'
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

export type OrderStageModel = {
  spine: SpineStage[];
  workshop: WorkshopAgg[];
  /** Sex bloki oralig'i (birinchi navbat → oxirgi qadoqlash). */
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

type TimingItem = {
  itemStatus?: string | null;
  queuedAt?: string | Date | null;
  washingStartedAt?: string | Date | null;
  washedAt?: string | Date | null;
  packagingStartedAt?: string | Date | null;
  packagedAt?: string | Date | null;
};

type TimingOrder = {
  status?: string | null;
  fulfillmentMode?: string | null;
  createdAt?: string | Date | null;
  pickedUpAt?: string | Date | null;
  deliveredAt?: string | Date | null;
  completedAt?: string | Date | null;
  cancelledAt?: string | Date | null;
  pickupEnRouteAt?: string | Date | null;
  deliveryEnRouteAt?: string | Date | null;
  items?: TimingItem[] | null;
};

function toIso(value?: string | Date | null): string | null {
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

function minIso(values: (string | null)[]): string | null {
  const sorted = values.filter((v): v is string => Boolean(v)).sort();
  return sorted[0] ?? null;
}

function maxIso(values: (string | null)[]): string | null {
  const sorted = values.filter((v): v is string => Boolean(v)).sort();
  return sorted.length ? sorted[sorted.length - 1]! : null;
}

function avg(values: number[]): number | null {
  if (!values.length) return null;
  return Math.round(values.reduce((s, n) => s + n, 0) / values.length);
}

function maxOf(values: number[]): number | null {
  if (!values.length) return null;
  return Math.max(...values);
}

const PRE_PICKUP = new Set(['pending', 'in_transit']);
const DELIVERY_WAIT_NOW = new Set([
  'packaged',
  'ready_for_delivery',
  'pending_storage',
  'in_storage',
]);
const PICKUP_SPINE_KEYS: SpineKey[] = [
  'pickup_wait',
  'pickup_en_route',
  'pickup',
];

/** Sex bloki olib kelish qatorlaridan keyin qo'yiladi. */
export function lastPickupSpineIndex(spine: SpineStage[]): number {
  let idx = -1;
  for (let i = 0; i < spine.length; i++) {
    if (PICKUP_SPINE_KEYS.includes(spine[i]!.key)) idx = i;
  }
  return idx;
}

export function spineTimingLabelKey(
  stage: SpineStage,
  isOnSite: boolean,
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
    case 'delivery_wait':
      return 'orderDetail.stageTiming.deliveryWait';
    case 'delivery':
      return stage.ongoing
        ? 'orderDetail.stageTiming.deliveryEnRoute'
        : 'orderDetail.stageTiming.delivery';
    case 'completed':
      return 'orderDetail.stageTiming.completed';
  }
}

function pushInterval(
  spine: SpineStage[],
  key: SpineKey,
  startAt: string | null,
  endAt: string | null,
  ongoing: boolean,
  clock: string,
): void {
  if (!startAt) return;
  const end = ongoing ? clock : endAt;
  if (!ongoing && !end) return;
  const minutes = durationMinutesBetween(startAt, end);
  const zeroWait =
    (key === 'pickup_wait' || key === 'delivery_wait') &&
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
  });
}

type IntervalPick = {
  start: string | null;
  end: string | null;
  minutes: number;
  ongoing: boolean;
} | null;

function pickWashQueue(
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
  if (
    allowOngoing &&
    (item.itemStatus === 'queued' || item.itemStatus === 'pending_intake')
  ) {
    const minutes = durationMinutesBetween(start, now);
    return minutes == null
      ? null
      : { start, end: now, minutes, ongoing: true };
  }
  return null;
}

function pickWash(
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

function pickPackQueue(
  item: TimingItem,
  now: string,
  allowOngoing: boolean,
): IntervalPick {
  const start = toIso(item.washedAt);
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

function pickPack(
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

function aggregateWorkshop(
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
  // Davom etayotgan bo'lsa max ga qo'shamiz — «eng uzun kutish» ko'rinsin.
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

/** Bitta buyum — 4 bosqich, har biri range bilan. */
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

/**
 * Buyurtma: logistika umurtqasi + sex agregati.
 */
export function buildOrderStageModel(order: TimingOrder): OrderStageModel {
  const items = order.items ?? [];
  const status = order.status ?? '';
  const createdAt = toIso(order.createdAt);
  const pickedUpAt = toIso(order.pickedUpAt);
  const pickupEnRouteAt = toIso(order.pickupEnRouteAt);
  const deliveryEnRouteAt = toIso(order.deliveryEnRouteAt);
  const deliveredAt =
    toIso(order.deliveredAt) ?? toIso(order.completedAt);
  const completedAt = toIso(order.completedAt) ?? deliveredAt;
  const cancelledAt = toIso(order.cancelledAt);
  // Yopilgan/bekor qilinganda «hozir» bo‘lmasin — soat yakuniy nuqta.
  const freezeAt =
    completedAt ?? deliveredAt ?? (status === 'cancelled' ? cancelledAt : null);
  const allowOngoing = !freezeAt;
  const now = freezeAt ?? new Date().toISOString();
  const workshopAllowOngoing = allowOngoing && !PRE_PICKUP.has(status);

  const packagedTimes = items.map((i) => toIso(i.packagedAt));
  const queuedTimes = items.map((i) => toIso(i.queuedAt));
  const lastPackagedAt = maxIso(packagedTimes);
  const firstQueuedAt = minIso(queuedTimes);
  const allPackaged =
    items.length > 0 && packagedTimes.every((t) => Boolean(t));

  const spine: SpineStage[] = [];

  // 1) Buyurtma olindi — nuqta
  spine.push({
    key: 'received',
    startAt: createdAt,
    endAt: createdAt,
    minutes: 0,
    ongoing: false,
    state: createdAt ? 'done' : 'pending',
  });

  // 2) Olib kelish — kutish / yo'lda / yetib keldi (holatga qarab)
  const enRouteStart =
    pickupEnRouteAt ?? (status === 'in_transit' ? createdAt : null);

  if (pickedUpAt) {
    if (enRouteStart && createdAt && enRouteStart !== createdAt) {
      pushInterval(spine, 'pickup_wait', createdAt, enRouteStart, false, now);
    }
    pushInterval(
      spine,
      'pickup',
      enRouteStart ?? createdAt,
      pickedUpAt,
      false,
      now,
    );
  } else if (status === 'in_transit' && allowOngoing) {
    if (enRouteStart && createdAt && enRouteStart !== createdAt) {
      pushInterval(spine, 'pickup_wait', createdAt, enRouteStart, false, now);
    }
    pushInterval(
      spine,
      'pickup_en_route',
      enRouteStart ?? createdAt,
      null,
      true,
      now,
    );
  } else if (status === 'pending' && allowOngoing) {
    pushInterval(spine, 'pickup_wait', createdAt, null, true, now);
  } else if (status === 'cancelled' && !pickedUpAt && createdAt && freezeAt) {
    pushInterval(spine, 'pickup_wait', createdAt, freezeAt, false, now);
  }

  // 3) Yetkazish navbati — faqat tayyor (yoki yo'lga chiqqan) holatda
  const waitStart = lastPackagedAt;
  if (deliveryEnRouteAt && waitStart && deliveryEnRouteAt !== waitStart) {
    pushInterval(
      spine,
      'delivery_wait',
      waitStart,
      deliveryEnRouteAt,
      false,
      now,
    );
  } else if (
    waitStart &&
    allPackaged &&
    allowOngoing &&
    DELIVERY_WAIT_NOW.has(status) &&
    !deliveryEnRouteAt
  ) {
    pushInterval(spine, 'delivery_wait', waitStart, null, true, now);
  }

  // 4) Yetkazish yo'li
  if (deliveryEnRouteAt && deliveredAt) {
    pushInterval(
      spine,
      'delivery',
      deliveryEnRouteAt,
      deliveredAt,
      false,
      now,
    );
  } else if (
    status === 'out_for_delivery' &&
    (deliveryEnRouteAt || waitStart) &&
    allowOngoing
  ) {
    pushInterval(
      spine,
      'delivery',
      deliveryEnRouteAt ?? waitStart,
      null,
      true,
      now,
    );
  } else if (deliveredAt && waitStart && !deliveryEnRouteAt) {
    pushInterval(spine, 'delivery', waitStart, deliveredAt, false, now);
  }

  // 5) Yopildi
  if (completedAt || deliveredAt) {
    const at = completedAt ?? deliveredAt;
    spine.push({
      key: 'completed',
      startAt: at,
      endAt: at,
      minutes: 0,
      ongoing: false,
      state: 'done',
    });
  }

  const workshopKeys: {
    key: WorkshopKey;
    pick: (
      item: TimingItem,
      now: string,
      allowOngoing: boolean,
    ) => IntervalPick;
  }[] = [
    { key: 'wash_queue', pick: pickWashQueue },
    { key: 'wash', pick: pickWash },
    { key: 'pack_queue', pick: pickPackQueue },
    { key: 'pack', pick: pickPack },
  ];
  const workshop = workshopKeys
    .map(({ key, pick }) =>
      aggregateWorkshop(items, key, pick, now, workshopAllowOngoing),
    )
    .filter((row) => row.doneCount > 0 || row.ongoingCount > 0);

  const workshopStart =
    PRE_PICKUP.has(status) && !pickedUpAt
      ? null
      : (firstQueuedAt ?? pickedUpAt);
  const workshopEndDone = allPackaged ? lastPackagedAt : null;
  const workshopOngoing =
    workshopAllowOngoing &&
    Boolean(workshopStart) &&
    !allPackaged &&
    items.some((i) => {
      const s = i.itemStatus ?? '';
      return (
        s === 'queued' ||
        s === 'washing' ||
        s === 'washed' ||
        s === 'packaging' ||
        s === 'pending_intake'
      );
    });
  let workshopRange: OrderStageModel['workshopRange'] = null;
  if (workshopStart && (workshopEndDone || workshopOngoing || workshop.length)) {
    const end = workshopEndDone ?? (workshopOngoing ? null : freezeAt);
    const minutes = end
      ? durationMinutesBetween(workshopStart, end)
      : workshopOngoing
        ? durationMinutesBetween(workshopStart, now)
        : null;
    workshopRange = {
      startAt: workshopStart,
      endAt: end,
      minutes,
      ongoing: workshopOngoing && !end,
    };
  }

  const totalEnd = deliveredAt ?? completedAt ?? freezeAt;
  const totalOngoing = Boolean(createdAt) && !totalEnd && allowOngoing;
  const total = {
    startAt: createdAt,
    endAt: totalEnd,
    minutes: totalEnd
      ? durationMinutesBetween(createdAt, totalEnd)
      : totalOngoing
        ? durationMinutesBetween(createdAt, now)
        : null,
    ongoing: totalOngoing,
  };

  return {
    spine: spine.filter(
      (s) =>
        s.key === 'received' ||
        s.state !== 'pending' ||
        s.minutes != null ||
        s.startAt != null,
    ),
    workshop,
    workshopRange,
    total,
    itemCount: items.length,
  };
}
