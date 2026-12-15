import { OrderLifecycleStatus } from '../enums';

export interface StageTimingFields {
  stageStartedAt: string | null;
  stageElapsedMinutes: number | null;
  completedDurationMinutes: number | null;
}

type DateLike = Date | string | null | undefined;

function toMs(value: DateLike): number | null {
  if (!value) return null;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function elapsedMinutesSince(
  since: DateLike,
  nowMs = Date.now(),
): number | null {
  const start = toMs(since);
  if (start == null) return null;
  return Math.max(0, Math.round((nowMs - start) / 60_000));
}

export function durationMinutesBetween(
  start: DateLike,
  end: DateLike,
): number | null {
  const startMs = toMs(start);
  const endMs = toMs(end);
  if (startMs == null || endMs == null) return null;
  return Math.max(0, Math.round((endMs - startMs) / 60_000));
}

function firstDurationMinutes(
  end: DateLike,
  ...starts: DateLike[]
): number | null {
  if (!end) return null;
  for (const start of starts) {
    const value = durationMinutesBetween(start, end);
    if (value != null) return value;
  }
  return null;
}

export function buildStageTiming(
  stageStartedAt: DateLike,
  completedStart?: DateLike,
  completedEnd?: DateLike,
): StageTimingFields {
  const startedIso =
    stageStartedAt instanceof Date
      ? stageStartedAt.toISOString()
      : stageStartedAt
        ? new Date(stageStartedAt).toISOString()
        : null;

  return {
    stageStartedAt: startedIso,
    stageElapsedMinutes: elapsedMinutesSince(stageStartedAt),
    completedDurationMinutes: durationMinutesBetween(
      completedStart,
      completedEnd,
    ),
  };
}

export function resolveWorkItemStageStart(
  item: {
    itemStatus: string;
    createdAt?: Date | null;
    updatedAt?: Date | null;
    queuedAt?: Date | null;
    washingStartedAt?: Date | null;
    packagingStartedAt?: Date | null;
    washedAt?: Date | null;
    packagedAt?: Date | null;
  },
  stage: string,
): Date | null {
  const status = item.itemStatus;
  if (stage === 'queued') {
    if (status === OrderLifecycleStatus.QUEUED) {
      return item.queuedAt ?? item.createdAt ?? item.updatedAt ?? null;
    }
    if (status === OrderLifecycleStatus.WASHING) {
      return item.washingStartedAt ?? item.updatedAt ?? null;
    }
  }
  if (stage === 'washing' && status === OrderLifecycleStatus.WASHING) {
    return item.washingStartedAt ?? item.updatedAt ?? null;
  }
  if (stage === 'queue') {
    if (status === OrderLifecycleStatus.WASHED) {
      return item.washedAt ?? item.updatedAt ?? null;
    }
    if (status === OrderLifecycleStatus.PACKAGING) {
      return item.packagingStartedAt ?? item.updatedAt ?? null;
    }
  }
  if (stage === 'packaging' && status === OrderLifecycleStatus.PACKAGING) {
    return item.packagingStartedAt ?? item.updatedAt ?? null;
  }
  return null;
}

export function resolveWorkItemCompletedDuration(
  item: {
    washingStartedAt?: Date | null;
    washedAt?: Date | null;
    packagingStartedAt?: Date | null;
    packagedAt?: Date | null;
    queuedAt?: Date | null;
    createdAt?: Date | null;
  },
  role?: 'washer' | 'packager',
): number | null {
  if (role === 'packager') {
    return (
      durationMinutesBetween(item.packagingStartedAt, item.packagedAt) ??
      durationMinutesBetween(item.washedAt, item.packagedAt)
    );
  }
  if (role === 'washer') {
    return (
      durationMinutesBetween(item.washingStartedAt, item.washedAt) ??
      durationMinutesBetween(item.queuedAt, item.washedAt) ??
      durationMinutesBetween(item.createdAt, item.washedAt)
    );
  }
  if (item.packagedAt) {
    return (
      durationMinutesBetween(item.packagingStartedAt, item.packagedAt) ??
      durationMinutesBetween(item.washedAt, item.packagedAt)
    );
  }
  if (item.washedAt) {
    return (
      durationMinutesBetween(item.washingStartedAt, item.washedAt) ??
      durationMinutesBetween(item.queuedAt, item.washedAt) ??
      durationMinutesBetween(item.createdAt, item.washedAt)
    );
  }
  return null;
}

export type ItemProcessKind = 'wash' | 'pack' | 'queue';

export function resolveItemProcessDuration(item: {
  itemStatus: string;
  washingStartedAt?: Date | null;
  washedAt?: Date | null;
  packagingStartedAt?: Date | null;
  packagedAt?: Date | null;
  queuedAt?: Date | null;
  createdAt?: Date | null;
}): { minutes: number | null; kind: ItemProcessKind | null } {
  const pack =
    durationMinutesBetween(item.packagingStartedAt, item.packagedAt) ??
    (item.packagedAt
      ? durationMinutesBetween(item.washedAt, item.packagedAt)
      : null);
  if (pack != null) return { minutes: pack, kind: 'pack' };

  const wash =
    durationMinutesBetween(item.washingStartedAt, item.washedAt) ??
    durationMinutesBetween(item.queuedAt, item.washedAt) ??
    durationMinutesBetween(item.createdAt, item.washedAt);
  if (wash != null) return { minutes: wash, kind: 'wash' };

  if (item.itemStatus === OrderLifecycleStatus.QUEUED && item.queuedAt) {
    return {
      minutes: elapsedMinutesSince(item.queuedAt),
      kind: 'queue',
    };
  }

  return { minutes: null, kind: null };
}

export function resolveDriverStageStart(
  order: {
    status: string;
    createdAt?: Date | null;
    updatedAt?: Date | null;
    pickedUpAt?: Date | null;
    deliveredAt?: Date | null;
    pickupEnRouteAt?: Date | null;
    pickupInVanAt?: Date | null;
    deliveryEnRouteAt?: Date | null;
    workshopReleasedAt?: Date | null;
    pickupDriverAssignedAt?: Date | null;
    deliveryDriverAssignedAt?: Date | null;
  },
  phase: 'pickup' | 'delivery',
  stage: string,
): Date | null {
  if (phase === 'pickup') {
    if (stage === 'picked_up') return order.pickedUpAt ?? null;
    if (stage === 'in_van') {
      // Sexga topshirilgan, lekin tasdiqlanmagan buyurtma ham shu bo'limda
      // turadi — u yerda sanoq TOPSHIRISHDAN boshlanadi (kutish vaqti).
      if (order.status === 'pending_intake' && order.pickedUpAt) {
        return order.pickedUpAt;
      }
      return order.pickupInVanAt ?? order.pickupEnRouteAt ?? order.updatedAt ?? null;
    }
    if (stage === 'en_route') {
      return order.pickupEnRouteAt ?? order.updatedAt ?? null;
    }
    if (stage === 'assigned') {
      return order.pickupDriverAssignedAt ?? order.updatedAt ?? null;
    }
    if (stage === 'pool') return order.createdAt ?? null;
  }

  if (phase === 'delivery') {
    if (stage === 'delivered') return order.deliveredAt ?? null;
    // Mashinada: sanoq sexdan OLINGAN paytdan — buyum shundan beri
    // haydovchida turibdi.
    if (stage === 'in_van') {
      return order.workshopReleasedAt ?? order.updatedAt ?? null;
    }
    if (stage === 'en_route') {
      return order.deliveryEnRouteAt ?? order.updatedAt ?? null;
    }
    if (stage === 'assigned') {
      return order.deliveryDriverAssignedAt ?? order.updatedAt ?? null;
    }
    if (stage === 'pool') return order.updatedAt ?? order.createdAt ?? null;
  }

  return null;
}

export function resolveDriverCompletedDuration(
  order: {
    pickupEnRouteAt?: Date | null;
    deliveryEnRouteAt?: Date | null;
    pickupDriverAssignedAt?: Date | null;
    deliveryDriverAssignedAt?: Date | null;
    pickupScheduledAt?: Date | null;
    deliveryScheduledAt?: Date | null;
    pickedUpAt?: Date | null;
    deliveredAt?: Date | null;
    createdAt?: Date | null;
  },
  phase: 'pickup' | 'delivery',
): number | null {
  if (phase === 'pickup' && order.pickedUpAt) {
    return firstDurationMinutes(
      order.pickedUpAt,
      order.pickupEnRouteAt,
      order.pickupDriverAssignedAt,
      order.pickupScheduledAt,
      order.createdAt,
    );
  }
  if (phase === 'delivery' && order.deliveredAt) {
    return firstDurationMinutes(
      order.deliveredAt,
      order.deliveryEnRouteAt,
      order.deliveryDriverAssignedAt,
      order.deliveryScheduledAt,
      order.createdAt,
    );
  }
  return null;
}

export type DriverStageDurationKind = 'pickup' | 'delivery';

export function resolveDriverStageDurationKind(
  phase: 'pickup' | 'delivery',
): DriverStageDurationKind {
  return phase;
}

export function applyItemStageTimestamps(
  item: {
    itemStatus: string;
    queuedAt?: Date | null;
    washingStartedAt?: Date | null;
    packagingStartedAt?: Date | null;
  },
  nextStatus: OrderLifecycleStatus,
  now = new Date(),
): void {
  if (
    nextStatus === OrderLifecycleStatus.QUEUED &&
    item.itemStatus !== OrderLifecycleStatus.QUEUED
  ) {
    item.queuedAt = now;
  }
  if (
    nextStatus === OrderLifecycleStatus.WASHING &&
    item.itemStatus !== OrderLifecycleStatus.WASHING
  ) {
    item.washingStartedAt = now;
  }
  if (
    nextStatus === OrderLifecycleStatus.PACKAGING &&
    item.itemStatus !== OrderLifecycleStatus.PACKAGING
  ) {
    item.packagingStartedAt = now;
  }
}

/**
 * Buyum sexda haddan ortiq turib qoldimi: ishda 1,5 soat, navbatda 3 soat.
 * Rahbarning bo'lim sahifasi va AI xulosasi bitta chegaradan.
 */
export function isStageStuck(
  stage: 'active' | 'waiting',
  elapsedMinutes: number | null | undefined,
): boolean {
  return (elapsedMinutes ?? 0) >= (stage === 'active' ? 90 : 180);
}
