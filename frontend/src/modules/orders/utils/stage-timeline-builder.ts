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

function mkWorkshopSegment(
  items: TimingItem[],
  windowStart: string,
  windowEnd: string | null,
  allowOngoing: boolean,
  now: string,
  cycleIndex: number,
): TimelineSegment | null {
  const clock = windowEnd ?? now;
  const filtered = items.map((item) => filterItemToWindow(item, windowStart, clock));
  const workshopKeys: {
    key: WorkshopKey;
    pick: typeof pickWashQueue;
  }[] = [
    { key: 'wash_queue', pick: pickWashQueue },
    { key: 'wash', pick: pickWash },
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
      ['queued', 'washing', 'washed', 'packaging'].includes(i.itemStatus ?? ''),
    );

  if (!rows.length && !workshopStart) return null;

  const rangeEnd = workshopEnd ?? (ongoing ? null : windowEnd);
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

/** Buyum timestamp'larini oynaga qisqartiradi (qayta yuvish tsikli uchun). */
function filterItemToWindow(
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
      } else if (ctx.allowOngoing) {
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
        const packAt = maxIso(items.map((i) => toIso(i.packagedAt)));
        const ws = mkWorkshopSegment(
          items,
          intakeEnd,
          packAt && packAt > intakeEnd ? packAt : null,
          ctx.allowOngoing,
          ctx.now,
          workshopCycle,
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

  const workshopStart = intakeEnd ?? minIso(items.map((i) => toIso(i.queuedAt)));
  const firstPackAt = maxIso(items.map((i) => toIso(i.packagedAt)));
  const hasReturn = events.some(
    (e) =>
      e.type === 'returned_from_delivery' || e.type === 'returned_for_rewash',
  );

  if (workshopStart && !hasReturn) {
    const ws = mkWorkshopSegment(
      items,
      workshopStart,
      firstPackAt && status !== 'queued' && status !== 'washing' ? firstPackAt : null,
      allowOngoing && !PRE_PICKUP.has(status) && status !== 'pending_intake',
      now,
      0,
    );
    if (ws) segments.push(ws);
  } else if (workshopStart && hasReturn && firstPackAt) {
    const firstReturn = events.find(
      (e) =>
        e.type === 'returned_from_delivery' || e.type === 'returned_for_rewash',
    );
    if (firstReturn && workshopStart < firstReturn.at) {
      const ws = mkWorkshopSegment(
        items,
        workshopStart,
        firstPackAt < firstReturn.at ? firstPackAt : firstReturn.at,
        false,
        now,
        0,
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
