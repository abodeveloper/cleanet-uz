/**
 * Buyurtma timeline — jurnal + timestamp gibrid.
 * Ko‘p tsiklli oqim: sex → yetkazish → qaytarish → ombor → qayta yuvish → qayta yetkazish.
 */

import type {
  OrderStageModel,
  SpineKey,
  SpineStage,
  TimelineSegment,
  TimingActivityLog,
  TimingItem,
  TimingOrder,
  WorkshopKey,
} from './stage-timeline-types';

export {
  durationMinutesBetween,
  buildItemStageTimeline,
} from './stage-timeline-types';

import {
  durationMinutesBetween,
  toIso,
  minIso,
  maxIso,
  nearEqualIso,
  pushInterval,
  pushPoint,
  aggregateWorkshop,
  pickWashQueue,
  pickWash,
  pickDry,
  pickExtraWork,
  pickPackQueue,
  pickPack,
  PRE_PICKUP,
} from './stage-timeline-types';

type TimelineEvent = {
  at: string;
  type: string;
  meta?: Record<string, unknown> | null;
};

type BuildCtx = {
  status: string;
  allowOngoing: boolean;
  now: string;
  freezeAt: string | null;
  isCustomerDelivery: boolean;
};

function sortedLogs(order: TimingOrder): TimingActivityLog[] {
  return [...(order.activityLogs ?? [])].sort((a, b) =>
    String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')),
  );
}

function collectTimelineEvents(order: TimingOrder): TimelineEvent[] {
  const events: TimelineEvent[] = sortedLogs(order).map((log) => ({
    at: toIso(log.createdAt) ?? '',
    type: log.activityType ?? '',
    meta: log.metadata,
  }));

  const addSynthetic = (at: string | null, type: string) => {
    if (!at) return;
    if (events.some((e) => e.type === type && e.at === at)) return;
    events.push({ at, type, meta: null });
  };

  addSynthetic(toIso(order.pickupEnRouteAt), 'en_route_confirmed');
  addSynthetic(toIso(order.deliveryEnRouteAt), 'delivery_started');
  addSynthetic(toIso(order.deliveredAt), 'delivery_completed');
  addSynthetic(toIso(order.storedAt), 'storage_confirmed');

  return events
    .filter((e) => Boolean(e.at))
    .sort((a, b) => a.at.localeCompare(b.at));
}

function eventsAfter(
  events: TimelineEvent[],
  since: string,
  exclusive = false,
): TimelineEvent[] {
  return events.filter((e) => (exclusive ? e.at > since : e.at >= since));
}

type LogisticsMode = 'driver' | 'customer';

function closePhase(
  key: SpineKey,
  start: string,
  end: string,
  spine: SpineStage[],
  now: string,
  logisticsMode?: LogisticsMode,
): void {
  pushInterval(spine, key, start, end, false, now, logisticsMode);
}

function resolveDeliveryModeAt(
  order: TimingOrder,
  events: TimelineEvent[],
  at: string,
): LogisticsMode {
  const changes = events
    .filter(
      (e) =>
        e.type === 'logistics_mode_changed' &&
        e.meta?.deliveryMode != null,
    )
    .sort((a, b) => a.at.localeCompare(b.at));

  if (!changes.length) {
    return order.deliveryMode === 'customer' ? 'customer' : 'driver';
  }

  const firstFrom = (changes[0]!.meta!.deliveryMode as { from?: string }).from;
  let current: LogisticsMode =
    firstFrom === 'customer'
      ? 'customer'
      : firstFrom === 'driver'
        ? 'driver'
        : order.deliveryMode === 'customer'
          ? 'customer'
          : 'driver';

  for (const e of changes) {
    if (e.at > at) break;
    const to = (e.meta!.deliveryMode as { to?: string }).to;
    if (to === 'customer' || to === 'driver') current = to;
  }
  return current;
}

function poolLogisticsMode(deliveryMode: LogisticsMode): LogisticsMode | undefined {
  return deliveryMode === 'customer' ? 'customer' : 'driver';
}

/** Buyum tsexda ishda yoki navbatda. */
const IN_WORKSHOP = new Set(['queued', 'washing', 'washed', 'packaging']);

function mkWorkshopSegment(
  items: TimingItem[],
  windowStart: string,
  windowEnd: string | null,
  allowOngoing: boolean,
  now: string,
  cycleIndex: number,
  stageLog?: ItemStageLog,
): TimelineSegment | null {
  const clock = windowEnd ?? now;
  const filtered = items.map((item) =>
    filterItemToWindow(item, windowStart, clock, stageLog),
  );
  const workshopKeys: {
    key: WorkshopKey;
    pick: typeof pickWashQueue;
  }[] = [
    { key: 'wash_queue', pick: pickWashQueue },
    { key: 'wash', pick: pickWash },
    { key: 'dry', pick: pickDry },
    { key: 'extra_work', pick: pickExtraWork },
    { key: 'pack_queue', pick: pickPackQueue },
    { key: 'pack', pick: pickPack },
  ];
  const rows = workshopKeys
    .map(({ key, pick }) =>
      aggregateWorkshop(filtered, key, pick, clock, allowOngoing && !windowEnd),
    )
    .filter((row) => row.doneCount > 0 || row.ongoingCount > 0);

  const starts = filtered.flatMap((i) => [
    toIso(i.queuedAt),
    toIso(i.washingStartedAt),
  ]);
  const ends = filtered.flatMap((i) => [toIso(i.packagedAt)]);
  const workshopStart = minIso(starts.filter((t): t is string => Boolean(t)));
  const workshopEnd = maxIso(ends.filter((t): t is string => Boolean(t)));
  const ongoing =
    allowOngoing &&
    !windowEnd &&
    filtered.some((i) =>
      IN_WORKSHOP.has(i.itemStatus ?? ''),
    );

  if (!rows.length && !workshopStart) return null;

  const rangeEnd = ongoing ? null : (workshopEnd ?? windowEnd);
  return {
    kind: 'workshop',
    cycleIndex,
    itemCount: items.length,
    rows,
    range:
      workshopStart || ongoing
        ? {
            startAt: workshopStart ?? windowStart,
            endAt: rangeEnd,
            minutes: rangeEnd
              ? durationMinutesBetween(workshopStart ?? windowStart, rangeEnd)
              : ongoing
                ? durationMinutesBetween(workshopStart ?? windowStart, now)
                : null,
            ongoing,
          }
        : null,
  };
}

/**
 * BOSQICH VAQTLARI JURNALDAN TIKLANADI (MUHIM).
 *
 * Qayta yuvishga qaytarilganda buyumning `washing_started_at`,
 * `washed_at`, `packaging_started_at`, `packaged_at` ustunlari
 * TOZALANADI (yangi tsikl uchun), `queued_at` esa qaytadan yoziladi.
 * Shu sababli timeline birinchi sex tsiklini xom ustunlardan tiklay
 * olmasdi va u butunlay yo'qolib ketardi — ekranda faqat «Sex
 * (2-tsikli)» qolardi.
 *
 * `item_status_changed` jurnali esa hech qachon o'chmaydi va har bir
 * o'tishni buyum kodi bilan saqlaydi. Shuning uchun oynadagi bosqich
 * vaqtlari SHU JURNALDAN olinadi; xom ustunlar faqat zaxira (jurnali
 * yo'q eski buyurtmalar uchun).
 */
type StageTransition = {
  at: string;
  status: string;
  /** `washed` da — quritish shu yuvishniki (qayta yuvilganda ustunlar almashadi). */
  dryReadyAt?: string | null;
  dryingLocation?: string | null;
  /** `work_*` da — qaysi ish. */
  work?: string;
};
export type ItemStageLog = Map<string, StageTransition[]>;

const STAGE_STATUSES = new Set([
  'queued',
  'washing',
  'washed',
  'packaging',
  'packaged',
]);

export function collectItemStageLog(order: TimingOrder): ItemStageLog {
  const log: ItemStageLog = new Map();
  for (const entry of sortedLogs(order)) {
    const shortId = entry.shortId?.trim();
    const at = toIso(entry.createdAt);
    if (!shortId || !at) continue;
    const meta = entry.metadata ?? {};
    const text = (v: unknown) => (typeof v === 'string' ? v : null);
    let row: StageTransition | null = null;
    if (entry.activityType === 'item_status_changed') {
      const status = entry.toStatus ?? '';
      if (STAGE_STATUSES.has(status)) {
        row = { at, status, dryReadyAt: toIso(text(meta.dryReadyAt)), dryingLocation: text(meta.dryingLocation) };
      }
    } else if (entry.activityType === 'order_updated') {
      // Xodim shu buyumning qurish vaqtini o'zgartirgan (`setDryingTime`).
      const change = (meta.changes as { dryReadyAt?: { to?: unknown } } | undefined)?.dryReadyAt;
      const to = toIso(text(change?.to));
      if (to) row = { at, status: 'dry_time', dryReadyAt: to };
    } else if (entry.activityType === 'item_work' && meta.leg === 'after_wash') {
      row = { at, status: `work_${text(meta.step) ?? ''}`, work: text(meta.work) ?? '' };
    }
    if (!row) continue;
    log.set(shortId, [...(log.get(shortId) ?? []), row]);
  }
  return log;
}

/** Yuvishdan keyingi qo'shimcha ishlar shu yuvishdan so'ng qachon boshlanib, qachon hammasi tugagan. */
export function afterWorkFromLog(
  transitions: StageTransition[],
  washedAt: string | null,
  until: string,
  count: number,
): TimingItem['afterWork'] {
  if (!washedAt) return null;
  let startAt: string | null = null;
  let packed = false;
  const done = new Map<string, string>();
  for (const tr of transitions) {
    if (tr.at < washedAt || tr.at > until) continue;
    if (tr.status === 'packaging') packed = true;
    if (tr.status === 'work_start') startAt ??= tr.at;
    if (tr.status === 'work_done') done.set(tr.work ?? '', tr.at);
    if (tr.status === 'work_undo' && !done.delete(tr.work ?? '') && !done.size) startAt = null;
  }
  if (!startAt && !done.size) return null;
  const all = done.size > 0 && (packed || done.size >= count);
  return { startAt, endAt: all ? maxIso([...done.values()]) : null };
}

/** Buyum sahifasi: o'z jurnalidan qo'shimcha ishlar vaqti (oxirgi yuvishdan keyin). */
export function itemAfterWork(
  item: TimingItem & { activityLogs?: TimingActivityLog[] | null },
): TimingItem['afterWork'] {
  const shortId = item.shortId?.trim();
  const transitions = shortId ? collectItemStageLog({ activityLogs: item.activityLogs }).get(shortId) : null;
  const washed = transitions?.filter((tr) => tr.status === 'washed').at(-1);
  return transitions && washed
    ? afterWorkFromLog(transitions, washed.at, new Date().toISOString(), item.afterWorkCount ?? 0)
    : null;
}

/**
 * Oynadagi OXIRGI o'tish olinadi — xom ustunlar ham aynan shunday
 * ishlaydi (har kirishda qayta yoziladi). Bir tsikl ichida buyum
 * qayta yuvishga tushsa (`washed → queued → washing`) oxirgi urinish
 * ko'rsatiladi.
 */
function stagesFromLog(
  item: TimingItem,
  transitions: StageTransition[],
  windowStart: string,
  windowEnd: string,
): Partial<TimingItem> {
  const lastRow = (status: string) => {
    let found: StageTransition | null = null;
    for (const tr of transitions) {
      if (tr.status !== status) continue;
      if (tr.at < windowStart || tr.at > windowEnd) continue;
      found = tr;
    }
    return found as StageTransition | null;
  };
  const last = (status: string) => lastRow(status)?.at ?? null;
  const washed = lastRow('washed');
  const changed = lastRow('dry_time');
  const changedReady = changed && washed && changed.at >= washed.at ? changed.dryReadyAt : null;
  // Eski jurnalda quritish vaqti yo'q — ustundagisi faqat OXIRGI yuvishniki.
  const own = nearEqualIso(washed?.at ?? null, toIso(item.washedAt), 10_000);
  return {
    dryReadyAt: changedReady ?? washed?.dryReadyAt ?? (own ? item.dryReadyAt : null),
    dryingLocation: own ? item.dryingLocation : washed?.dryingLocation,
    afterWork: afterWorkFromLog(transitions, washed?.at ?? null, windowEnd, item.afterWorkCount ?? 0),
    queuedAt: last('queued'),
    washingStartedAt: last('washing'),
    washedAt: last('washed'),
    packagingStartedAt: last('packaging'),
    packagedAt: last('packaged'),
  };
}

/** Birinchi sex tsikli qachon boshlangan (jurnaldan) — xom `queued_at` qayta yozilgan bo'lsa. */
function firstQueuedFromLog(
  stageLog: ItemStageLog,
  before: string | null,
): string | null {
  const times: string[] = [];
  for (const transitions of stageLog.values()) {
    for (const tr of transitions) {
      if (tr.status !== 'queued') continue;
      if (before && tr.at >= before) continue;
      times.push(tr.at);
    }
  }
  return times.length ? minIso(times) : null;
}

/** Oynada qadoqlash yakunlangan oxirgi payt (jurnaldan, zaxira — ustunlar). */
function lastPackagedIn(
  items: TimingItem[],
  stageLog: ItemStageLog,
  windowStart: string | null,
  windowEnd: string | null,
): string | null {
  const from = windowStart ?? '';
  const to = windowEnd ?? '9999';
  const fromLog: string[] = [];
  for (const transitions of stageLog.values()) {
    for (const tr of transitions) {
      if (tr.status !== 'packaged') continue;
      if (tr.at < from || tr.at > to) continue;
      fromLog.push(tr.at);
    }
  }
  if (fromLog.length) return maxIso(fromLog);
  // Jurnalsiz eski buyurtma — xom ustun.
  const raw = items
    .map((i) => toIso(i.packagedAt))
    .filter((t): t is string => !!t && t >= from && t <= to);
  return raw.length ? maxIso(raw) : null;
}

/** Buyum bosqich vaqtlarini oynaga qisqartiradi (qayta yuvish tsikli uchun). */
function filterItemToWindow(
  item: TimingItem,
  windowStart: string,
  windowEnd: string,
  stageLog?: ItemStageLog,
): TimingItem {
  const transitions = item.shortId
    ? stageLog?.get(item.shortId.trim())
    : undefined;
  if (transitions?.length) {
    return {
      ...item,
      ...stagesFromLog(item, transitions, windowStart, windowEnd),
    };
  }
  return filterRawItemToWindow(item, windowStart, windowEnd);
}

function filterRawItemToWindow(
  item: TimingItem,
  windowStart: string,
  windowEnd: string,
): TimingItem {
  const clip = (v?: string | Date | null) => {
    const iso = toIso(v);
    if (!iso) return null;
    if (iso < windowStart || iso > windowEnd) return null;
    return iso;
  };
  return {
    ...item,
    queuedAt: clip(item.queuedAt) ?? (item.itemStatus === 'queued' ? windowStart : item.queuedAt),
    washingStartedAt: clip(item.washingStartedAt),
    washedAt: clip(item.washedAt),
    packagingStartedAt: clip(item.packagingStartedAt),
    packagedAt: clip(item.packagedAt),
  };
}

function buildPickupSpine(order: TimingOrder, ctx: BuildCtx): SpineStage[] {
  const spine: SpineStage[] = [];
  const createdAt = toIso(order.createdAt);
  const pickedUpAt = toIso(order.pickedUpAt);
  const pickupEnRouteAt = toIso(order.pickupEnRouteAt);
  const { status, allowOngoing, now } = ctx;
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
  } else if (
    status === 'cancelled' &&
    !pickedUpAt &&
    createdAt &&
    ctx.freezeAt
  ) {
    pushInterval(spine, 'pickup_wait', createdAt, ctx.freezeAt, false, now);
  }
  return spine;
}

function firstIntakeEnd(events: TimelineEvent[], items: TimingItem[]): string | null {
  for (const e of events) {
    if (
      e.type === 'pickup_items_recorded' ||
      e.type === 'intake_confirmed'
    ) {
      return e.at;
    }
  }
  return minIso(items.map((i) => toIso(i.queuedAt)));
}

function buildPostPackLogistics(
  order: TimingOrder,
  events: TimelineEvent[],
  packStart: string,
  ctx: BuildCtx,
  exclusiveStart = false,
): SpineStage[] {
  const spine: SpineStage[] = [];
  const postEvents = eventsAfter(events, packStart, exclusiveStart);
  let phaseStart = packStart;
  let deliveryMode = resolveDeliveryModeAt(order, events, packStart);
  let phase: 'pool' | 'scheduled' | 'en_route' | 'storage_pending' | 'in_storage' | null =
    'pool';

  const flush = (endAt: string, key: SpineKey) => {
    const modeTag =
      key === 'delivery_wait' ? poolLogisticsMode(deliveryMode) : undefined;
    if (phaseStart && endAt && phaseStart !== endAt) {
      closePhase(key, phaseStart, endAt, spine, ctx.now, modeTag);
    } else if (phaseStart && endAt && phaseStart === endAt && key === 'returned_from_delivery') {
      pushPoint(spine, key, endAt);
    }
    phaseStart = endAt;
  };

  const phaseKey = (): SpineKey => {
    switch (phase) {
      case 'pool':
        return 'delivery_wait';
      case 'scheduled':
        return 'delivery_scheduled';
      case 'en_route':
        return 'delivery_en_route';
      case 'storage_pending':
        return 'storage_pending';
      case 'in_storage':
        return 'in_storage';
      default:
        return 'delivery_wait';
    }
  };

  for (const e of postEvents) {
    switch (e.type) {
      case 'logistics_mode_changed': {
        const to = (e.meta?.deliveryMode as { to?: string } | undefined)?.to;
        if (to !== 'customer' && to !== 'driver') break;
        flush(e.at, phaseKey());
        deliveryMode = to;
        phase = 'pool';
        phaseStart = e.at;
        break;
      }
      case 'storage_requested':
        flush(e.at, phaseKey());
        phase = 'storage_pending';
        break;
      case 'storage_confirmed':
        flush(e.at, phaseKey());
        phase = 'in_storage';
        break;
      case 'retrieved_from_storage':
        flush(e.at, phaseKey());
        phase = 'pool';
        break;
      case 'delivery_driver_assigned':
        if (deliveryMode === 'customer') break;
        if (phase === 'pool' || phase === 'in_storage') {
          flush(e.at, phaseKey());
          phase = 'scheduled';
        } else if (phase === 'scheduled') {
          flush(e.at, 'delivery_scheduled');
          phase = 'scheduled';
          phaseStart = e.at;
        }
        break;
      case 'delivery_started':
        flush(e.at, phaseKey());
        phase = 'en_route';
        break;
      case 'delivery_completed':
        if (phase === 'en_route') {
          flush(e.at, 'delivery_en_route');
        } else {
          flush(e.at, phaseKey());
        }
        pushPoint(spine, 'delivery', e.at);
        phase = null;
        break;
      case 'returned_from_delivery':
        if (phase === 'en_route') {
          flush(e.at, 'delivery_en_route');
        } else {
          flush(e.at, phaseKey());
        }
        pushPoint(spine, 'returned_from_delivery', e.at);
        phase = null;
        break;
      default:
        break;
    }
  }

  if (phase && phaseStart && ctx.allowOngoing) {
    const status = order.status ?? '';
    const ongoing =
      (phase === 'pool' &&
        ['packaged', 'pending_storage'].includes(status)) ||
      (phase === 'scheduled' &&
        status === 'ready_for_delivery' &&
        deliveryMode === 'driver') ||
      (phase === 'en_route' && status === 'out_for_delivery') ||
      (phase === 'storage_pending' && status === 'pending_storage') ||
      (phase === 'in_storage' && status === 'in_storage');

    const poolMode = poolLogisticsMode(deliveryMode);
    if (ongoing) {
      pushInterval(
        spine,
        phaseKey(),
        phaseStart,
        null,
        true,
        ctx.now,
        phase === 'pool' ? poolMode : undefined,
      );
    } else if (phase !== 'pool' || ['packaged', 'pending_storage', 'in_storage', 'ready_for_delivery'].includes(status)) {
      // Yopilgan — freeze vaqtigacha
      if (ctx.freezeAt && phaseStart < ctx.freezeAt) {
        closePhase(
          phaseKey(),
          phaseStart,
          ctx.freezeAt,
          spine,
          ctx.now,
          phase === 'pool' ? poolMode : undefined,
        );
      }
    }
  }

  // Jurnal bo‘sh bo‘lsa — timestamp zaxira
  if (!spine.length && packStart) {
    const deliveryEnRouteAt = toIso(order.deliveryEnRouteAt);
    const deliveredAt = toIso(order.deliveredAt);
    const scheduledAt = postEvents.find((e) => e.type === 'delivery_driver_assigned')?.at ?? null;
    const fallbackMode = resolveDeliveryModeAt(order, events, packStart);
    const poolMode = poolLogisticsMode(fallbackMode);

    if (fallbackMode === 'customer') {
      if (deliveredAt) {
        pushInterval(spine, 'delivery_wait', packStart, deliveredAt, false, ctx.now, poolMode);
      } else if (
        // Tsexdagi buyurtmada mijoz hali hech narsa kutmayapti: ilgari yuvish
        // paytidayoq «Mijoz olib ketishi kutilmoqda» deb vaqt sanalardi.
        ctx.allowOngoing &&
        ['packaged', 'pending_storage', 'in_storage', 'ready_for_delivery'].includes(ctx.status)
      ) {
        pushInterval(spine, 'delivery_wait', packStart, null, true, ctx.now, poolMode);
      }
    } else if (scheduledAt && scheduledAt > packStart) {
      pushInterval(spine, 'delivery_wait', packStart, scheduledAt, false, ctx.now, poolMode);
      if (deliveryEnRouteAt) {
        pushInterval(spine, 'delivery_scheduled', scheduledAt, deliveryEnRouteAt, false, ctx.now);
      } else if (ctx.status === 'ready_for_delivery' && ctx.allowOngoing) {
        pushInterval(spine, 'delivery_scheduled', scheduledAt, null, true, ctx.now);
      }
      if (deliveryEnRouteAt && deliveredAt) {
        pushInterval(
          spine,
          'delivery_en_route',
          deliveryEnRouteAt,
          deliveredAt,
          false,
          ctx.now,
        );
        pushPoint(spine, 'delivery', deliveredAt);
      } else if (deliveryEnRouteAt && ctx.status === 'out_for_delivery' && ctx.allowOngoing) {
        pushInterval(spine, 'delivery_en_route', deliveryEnRouteAt, null, true, ctx.now);
      }
    } else if (deliveryEnRouteAt) {
      pushInterval(spine, 'delivery_wait', packStart, deliveryEnRouteAt, false, ctx.now, poolMode);
      if (deliveredAt) {
        pushInterval(
          spine,
          'delivery_en_route',
          deliveryEnRouteAt,
          deliveredAt,
          false,
          ctx.now,
        );
        pushPoint(spine, 'delivery', deliveredAt);
      } else if (ctx.allowOngoing) {
        pushInterval(spine, 'delivery_en_route', deliveryEnRouteAt, null, true, ctx.now);
      }
    } else if (ctx.allowOngoing && ['packaged', 'pending_storage', 'in_storage', 'ready_for_delivery'].includes(ctx.status)) {
      pushInterval(
        spine,
        'delivery_wait',
        packStart,
        null,
        true,
        ctx.now,
        poolMode,
      );
    }
  }

  return spine;
}

function buildReturnCycles(
  order: TimingOrder,
  events: TimelineEvent[],
  items: TimingItem[],
  ctx: BuildCtx,
): TimelineSegment[] {
  const segments: TimelineSegment[] = [];
  const stageLog = collectItemStageLog(order);
  const returns = events.filter(
    (e) =>
      e.type === 'returned_from_delivery' || e.type === 'returned_for_rewash',
  );
  let workshopCycle = 1;

  for (const ret of returns) {
    segments.push({
      kind: 'spine',
      stage: {
        key: 'returned_from_delivery',
        startAt: ret.at,
        endAt: ret.at,
        minutes: 0,
        ongoing: false,
        state: 'done',
      },
    });

    const intakeEnd = eventsAfter(events, ret.at).find(
      (e) =>
        e.type === 'intake_confirmed' ||
        e.type === 'pickup_items_recorded',
    )?.at;

    const intakeOngoing =
      ctx.allowOngoing &&
      (order.status === 'pending_intake' ||
        items.some((i) => i.itemStatus === 'pending_intake'));

    if (intakeOngoing && !intakeEnd) {
      segments.push({
        kind: 'spine',
        stage: {
          key: 'intake_wait',
          startAt: ret.at,
          endAt: null,
          minutes: durationMinutesBetween(ret.at, ctx.now) ?? 0,
          ongoing: true,
          state: 'active',
        },
      });
    } else if (intakeEnd) {
      const mins = durationMinutesBetween(ret.at, intakeEnd);
      if (mins != null && mins >= 1) {
        segments.push({
          kind: 'spine',
          stage: {
            key: 'intake_wait',
            startAt: ret.at,
            endAt: intakeEnd,
            minutes: mins,
            ongoing: false,
            state: 'done',
          },
        });
      }

      const isRewash =
        ret.type === 'returned_for_rewash' ||
        ret.meta?.reason === 'rework' ||
        eventsAfter(events, intakeEnd).some(
          (e) =>
            e.type === 'intake_confirmed' &&
            (e.meta?.reason === 'rework' || e.meta?.disposition === 'rewash'),
        );

      if (isRewash) {
        // Tsikl chegarasi — shu qabuldan keyingi oxirgi qadoqlash.
        const packAt = lastPackagedIn(items, stageLog, intakeEnd, null);
        const ws = mkWorkshopSegment(
          items,
          intakeEnd,
          packAt && packAt > intakeEnd ? packAt : null,
          ctx.allowOngoing,
          ctx.now,
          workshopCycle,
          stageLog,
        );
        if (ws) segments.push(ws);
        workshopCycle += 1;

        if (packAt && packAt > intakeEnd) {
          const logistics = buildPostPackLogistics(
            order,
            events,
            packAt,
            ctx,
            true,
          );
          for (const stage of logistics) {
            segments.push({ kind: 'spine', stage });
          }
        }
      } else {
        const logistics = buildPostPackLogistics(
          order,
          events,
          intakeEnd,
          ctx,
          true,
        );
        for (const stage of logistics) {
          segments.push({ kind: 'spine', stage });
        }
      }
    }
  }

  return segments;
}

function buildOnSiteOrderStageModel(order: TimingOrder): OrderStageModel {
  const items = order.items ?? [];
  const status = order.status ?? '';
  const createdAt = toIso(order.createdAt);
  const completedAt = toIso(order.completedAt) ?? toIso(order.deliveredAt);
  const cancelledAt = toIso(order.cancelledAt);
  const freezeAt =
    completedAt ?? (status === 'cancelled' ? cancelledAt : null);
  const allowOngoing = !freezeAt;
  const now = freezeAt ?? new Date().toISOString();
  const ctx: BuildCtx = {
    status,
    allowOngoing,
    now,
    freezeAt,
    isCustomerDelivery: order.deliveryMode === 'customer',
  };

  const firstWorkStart = minIso(
    items.map((i) => toIso(i.washingStartedAt) ?? toIso(i.createdAt)),
  );

  let arrivedAt = toIso(order.pickedUpAt);
  if (arrivedAt && completedAt && nearEqualIso(arrivedAt, completedAt)) {
    arrivedAt = firstWorkStart ?? arrivedAt;
  }
  if (!arrivedAt && (status === 'washing' || status === 'completed')) {
    arrivedAt = firstWorkStart;
  }

  const segments: TimelineSegment[] = [];
  segments.push({
    kind: 'spine',
    stage: {
      key: 'received',
      startAt: createdAt,
      endAt: createdAt,
      minutes: 0,
      ongoing: false,
      state: createdAt ? 'done' : 'pending',
    },
  });

  for (const s of buildPickupSpine(order, ctx)) {
    segments.push({ kind: 'spine', stage: s });
  }

  const workStart = arrivedAt ?? firstWorkStart;
  const workOngoing =
    allowOngoing && status === 'washing' && Boolean(workStart);
  if (workStart && (workOngoing || completedAt || status === 'washing')) {
    const workStages: SpineStage[] = [];
    pushInterval(workStages, 'work', workStart, completedAt, workOngoing, now);
    for (const s of workStages) segments.push({ kind: 'spine', stage: s });
  }

  if (completedAt) {
    segments.push({
      kind: 'spine',
      stage: {
        key: 'completed',
        startAt: completedAt,
        endAt: completedAt,
        minutes: 0,
        ongoing: false,
        state: 'done',
      },
    });
  }

  const spine = segments
    .filter((s): s is { kind: 'spine'; stage: SpineStage } => s.kind === 'spine')
    .map((s) => s.stage);

  const totalEnd = completedAt ?? freezeAt;
  return {
    segments,
    spine,
    workshop: [],
    workshopRange: null,
    total: {
      startAt: createdAt,
      endAt: totalEnd,
      minutes: totalEnd
        ? durationMinutesBetween(createdAt, totalEnd)
        : allowOngoing
          ? durationMinutesBetween(createdAt, now)
          : null,
      ongoing: Boolean(createdAt) && !totalEnd && allowOngoing,
    },
    itemCount: items.length,
  };
}

export function buildOrderStageModel(order: TimingOrder): OrderStageModel {
  if (order.fulfillmentMode === 'on_site') {
    return buildOnSiteOrderStageModel(order);
  }

  const items = order.items ?? [];
  const status = order.status ?? '';
  const createdAt = toIso(order.createdAt);
  const deliveredAt =
    toIso(order.deliveredAt) ?? toIso(order.completedAt);
  const completedAt = toIso(order.completedAt) ?? deliveredAt;
  const cancelledAt = toIso(order.cancelledAt);
  const freezeAt =
    completedAt ?? deliveredAt ?? (status === 'cancelled' ? cancelledAt : null);
  const allowOngoing = !freezeAt;
  const now = freezeAt ?? new Date().toISOString();
  const ctx: BuildCtx = {
    status,
    allowOngoing,
    now,
    freezeAt,
    isCustomerDelivery: order.deliveryMode === 'customer',
  };

  const events = collectTimelineEvents(order);
  const segments: TimelineSegment[] = [];

  segments.push({
    kind: 'spine',
    stage: {
      key: 'received',
      startAt: createdAt,
      endAt: createdAt,
      minutes: 0,
      ongoing: false,
      state: createdAt ? 'done' : 'pending',
    },
  });

  for (const s of buildPickupSpine(order, ctx)) {
    segments.push({ kind: 'spine', stage: s });
  }

  const pickedUpAt = toIso(order.pickedUpAt);
  const intakeEnd = firstIntakeEnd(events, items);
  if (pickedUpAt) {
    if (allowOngoing && status === 'pending_intake' && !intakeEnd) {
      segments.push({
        kind: 'spine',
        stage: {
          key: 'intake_wait',
          startAt: pickedUpAt,
          endAt: null,
          minutes: durationMinutesBetween(pickedUpAt, now) ?? 0,
          ongoing: true,
          state: 'active',
        },
      });
    } else if (intakeEnd && intakeEnd > pickedUpAt) {
      const mins = durationMinutesBetween(pickedUpAt, intakeEnd);
      if (mins != null && mins >= 1) {
        segments.push({
          kind: 'spine',
          stage: {
            key: 'intake_wait',
            startAt: pickedUpAt,
            endAt: intakeEnd,
            minutes: mins,
            ongoing: false,
            state: 'done',
          },
        });
      }
    }
  }

  const stageLog = collectItemStageLog(order);
  const firstReturnAt =
    events.find(
      (e) =>
        e.type === 'returned_from_delivery' || e.type === 'returned_for_rewash',
    )?.at ?? null;
  const workshopStart =
    intakeEnd ??
    minIso(
      items
        .map((i) => toIso(i.queuedAt))
        .filter((t): t is string => !!t && (!firstReturnAt || t < firstReturnAt)),
    ) ??
    firstQueuedFromLog(stageLog, firstReturnAt);
  /*
    Birinchi sex tsiklining yakuni — qaytarilishdan OLDINGI oxirgi
    qadoqlash. Xom ustunlardan olinsa qayta yuvishda u tozalangan
    bo'lardi va butun tsikl chizilmay qolardi.
  */
  const firstPackAt = stageLog.size
    ? lastPackagedIn(items, stageLog, null, firstReturnAt)
    : // Jurnalsiz eski buyurtmada xom ustun OXIRGI tsiklniki: uni
      // qirqmasdan olamiz, quyida qaytarilish payti bilan qisqartiriladi.
      maxIso(items.map((i) => toIso(i.packagedAt)));
  const hasReturn = events.some(
    (e) =>
      e.type === 'returned_from_delivery' || e.type === 'returned_for_rewash',
  );

  if (workshopStart && !hasReturn) {
    const ws = mkWorkshopSegment(
      items,
      workshopStart,
      // Bitta buyum qadoqlangani tsexni yopmaydi: qolganlari hali ishda bo'lsa
      // ularning quritishi va navbati ko'rinmay qolardi (2026-12-22).
      firstPackAt &&
        status !== 'queued' &&
        status !== 'washing' &&
        !(allowOngoing && items.some((i) => IN_WORKSHOP.has(i.itemStatus ?? '')))
        ? firstPackAt
        : null,
      allowOngoing && !PRE_PICKUP.has(status) && status !== 'pending_intake',
      now,
      0,
      stageLog,
    );
    if (ws) segments.push(ws);
  } else if (workshopStart && hasReturn) {
    const firstReturn = events.find(
      (e) =>
        e.type === 'returned_from_delivery' || e.type === 'returned_for_rewash',
    );
    if (firstReturn && workshopStart < firstReturn.at) {
      /*
        Birinchi tsikl qadoqlashgacha yetmagan bo'lishi ham mumkin
        (buyum yo'lda qaytgan). Ilgari `firstPackAt` majburiy edi va
        qayta yuvishda u tozalanib, butun tsikl chizilmay qolardi.
        Endi oyna qaytarilish payti bilan yopiladi; ichida hech narsa
        bo'lmasa `mkWorkshopSegment` o'zi `null` qaytaradi.
      */
      const ws = mkWorkshopSegment(
        items,
        workshopStart,
        firstPackAt && firstPackAt < firstReturn.at
          ? firstPackAt
          : firstReturn.at,
        false,
        now,
        0,
        stageLog,
      );
      if (ws) segments.push(ws);
    }
  }

  const packAnchor = firstPackAt ?? workshopStart;
  if (packAnchor && !hasReturn) {
    for (const stage of buildPostPackLogistics(order, events, packAnchor, ctx)) {
      segments.push({ kind: 'spine', stage });
    }
  } else if (packAnchor && hasReturn) {
    const firstReturn = events.find(
      (e) =>
        e.type === 'returned_from_delivery' || e.type === 'returned_for_rewash',
    );
    if (firstReturn) {
      for (const stage of buildPostPackLogistics(
        order,
        events,
        packAnchor,
        ctx,
      )) {
        if (stage.startAt && stage.startAt < firstReturn.at) {
          segments.push({ kind: 'spine', stage });
        }
      }
    }
  }

  for (const seg of buildReturnCycles(order, events, items, ctx)) {
    segments.push(seg);
  }

  if (completedAt || deliveredAt) {
    const at = completedAt ?? deliveredAt!;
    segments.push({
      kind: 'spine',
      stage: {
        key: 'completed',
        startAt: at,
        endAt: at,
        minutes: 0,
        ongoing: false,
        state: 'done',
      },
    });
  }

  const spine = segments
    .filter((s): s is { kind: 'spine'; stage: SpineStage } => s.kind === 'spine')
    .map((s) => s.stage);

  const workshopSegs = segments.filter((s) => s.kind === 'workshop');
  const lastWorkshop = workshopSegs[workshopSegs.length - 1];
  const workshop =
    lastWorkshop && lastWorkshop.kind === 'workshop' ? lastWorkshop.rows : [];
  const workshopRange =
    lastWorkshop && lastWorkshop.kind === 'workshop'
      ? lastWorkshop.range
      : null;

  const totalEnd = deliveredAt ?? completedAt ?? freezeAt;
  return {
    segments,
    spine,
    workshop,
    workshopRange,
    total: {
      startAt: createdAt,
      endAt: totalEnd,
      minutes: totalEnd
        ? durationMinutesBetween(createdAt, totalEnd)
        : allowOngoing
          ? durationMinutesBetween(createdAt, now)
          : null,
      ongoing: Boolean(createdAt) && !totalEnd && allowOngoing,
    },
    itemCount: items.length,
  };
}

/** @deprecated segmentlar ichidan hisoblanadi */
export function lastPreWorkshopSpineIndex(spine: SpineStage[]): number {
  const keys = new Set([
    'pickup_wait',
    'pickup_en_route',
    'pickup',
    'intake_wait',
  ]);
  let idx = -1;
  for (let i = 0; i < spine.length; i++) {
    if (keys.has(spine[i]!.key)) idx = i;
  }
  return idx;
}

export function lastPickupSpineIndex(spine: SpineStage[]): number {
  return lastPreWorkshopSpineIndex(spine);
}
