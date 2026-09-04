import { describe, expect, it } from 'vitest';
import { buildOrderStageModel } from './stage-timeline-builder';
import type { TimingOrder } from './stage-timeline-types';

const T0 = '2026-01-01T08:00:00.000Z';
const T1 = '2026-01-01T09:00:00.000Z';
const T2 = '2026-01-01T10:00:00.000Z';
const T3 = '2026-01-01T11:00:00.000Z';
const T4 = '2026-01-01T12:00:00.000Z';
const T5 = '2026-01-01T13:00:00.000Z';
const T6 = '2026-01-01T14:00:00.000Z';
const T7 = '2026-01-01T15:00:00.000Z';
const T8 = '2026-01-01T16:00:00.000Z';
const T9 = '2026-01-01T17:00:00.000Z';

function spineKeys(order: TimingOrder): string[] {
  return buildOrderStageModel(order).segments
    .filter((s) => s.kind === 'spine')
    .map((s) => (s.kind === 'spine' ? s.stage.key : ''));
}

function workshopCount(order: TimingOrder): number {
  return buildOrderStageModel(order).segments.filter((s) => s.kind === 'workshop')
    .length;
}

describe('buildOrderStageModel', () => {
  it('single cycle: pickup → workshop → delivery wait → scheduled → delivered', () => {
    const order: TimingOrder = {
      status: 'completed',
      createdAt: T0,
      pickedUpAt: T1,
      deliveredAt: T8,
      completedAt: T8,
      items: [
        {
          itemStatus: 'packaged',
          queuedAt: T2,
          washingStartedAt: T3,
          washedAt: T4,
          packagingStartedAt: T5,
          packagedAt: T6,
        },
      ],
      activityLogs: [
        { activityType: 'intake_confirmed', createdAt: T2 },
        {
          activityType: 'delivery_driver_assigned',
          createdAt: '2026-01-01T14:30:00.000Z',
          metadata: { isInitialSchedule: true },
        },
        { activityType: 'delivery_started', createdAt: T7 },
        { activityType: 'delivery_completed', createdAt: T8 },
      ],
    };

    const keys = spineKeys(order);
    expect(keys).toContain('received');
    expect(keys).toContain('pickup');
    expect(keys).toContain('intake_wait');
    expect(keys).toContain('delivery_wait');
    expect(keys).toContain('delivery_scheduled');
    expect(keys).toContain('delivery_en_route');
    expect(keys).toContain('delivery');
    expect(keys.filter((k) => k === 'delivery').length).toBe(1);
    expect(keys).toContain('completed');
    expect(workshopCount(order)).toBe(1);
  });

  it('packaged without schedule shows ongoing delivery wait', () => {
    const order: TimingOrder = {
      status: 'packaged',
      createdAt: T0,
      pickedUpAt: T1,
      items: [
        {
          itemStatus: 'packaged',
          queuedAt: T2,
          washingStartedAt: T3,
          washedAt: T4,
          packagingStartedAt: T5,
          packagedAt: T6,
        },
      ],
      activityLogs: [{ activityType: 'intake_confirmed', createdAt: T2 }],
    };

    const model = buildOrderStageModel(order);
    const wait = model.segments.find(
      (s) => s.kind === 'spine' && s.stage.key === 'delivery_wait',
    );
    expect(wait?.kind === 'spine' && wait.stage.ongoing).toBe(true);
  });

  it('storage request → confirm → retrieve → re-schedule', () => {
    const order: TimingOrder = {
      status: 'ready_for_delivery',
      createdAt: T0,
      pickedUpAt: T1,
      storedAt: T4,
      items: [
        {
          itemStatus: 'packaged',
          queuedAt: T2,
          washingStartedAt: T2,
          washedAt: T3,
          packagingStartedAt: T3,
          packagedAt: T3,
        },
      ],
      activityLogs: [
        { activityType: 'intake_confirmed', createdAt: T2 },
        { activityType: 'storage_requested', createdAt: T3 },
        { activityType: 'storage_confirmed', createdAt: T4 },
        { activityType: 'retrieved_from_storage', createdAt: T5 },
        {
          activityType: 'delivery_driver_assigned',
          createdAt: T6,
          metadata: { isInitialSchedule: true },
        },
      ],
    };

    const keys = spineKeys(order);
    expect(keys).toContain('storage_pending');
    expect(keys).toContain('in_storage');
    expect(keys).toContain('delivery_scheduled');
    const scheduledIdx = keys.indexOf('delivery_scheduled');
    const storageIdx = keys.indexOf('in_storage');
    expect(scheduledIdx).toBeGreaterThan(storageIdx);
  });

  it('return from delivery → rewash → second workshop cycle', () => {
    const order: TimingOrder = {
      status: 'packaged',
      createdAt: T0,
      pickedUpAt: T1,
      items: [
        {
          itemStatus: 'packaged',
          queuedAt: T2,
          washingStartedAt: T3,
          washedAt: T4,
          packagingStartedAt: T5,
          packagedAt: T9,
        },
      ],
      activityLogs: [
        { activityType: 'intake_confirmed', createdAt: T2 },
        {
          activityType: 'delivery_driver_assigned',
          createdAt: T6,
          metadata: { isInitialSchedule: true },
        },
        { activityType: 'delivery_started', createdAt: T7 },
        { activityType: 'returned_from_delivery', createdAt: T8 },
        {
          activityType: 'intake_confirmed',
          createdAt: T8,
          metadata: { disposition: 'rewash' },
        },
      ],
    };

    const model = buildOrderStageModel(order);
    const keys = spineKeys(order);
    expect(keys).toContain('returned_from_delivery');
    expect(workshopCount(order)).toBeGreaterThanOrEqual(2);
    const cycles = model.segments.filter((s) => s.kind === 'workshop');
    expect(cycles.some((c) => c.kind === 'workshop' && c.cycleIndex === 1)).toBe(
      true,
    );
  });

  it('return from delivery → reschedule without rewash', () => {
    const order: TimingOrder = {
      status: 'ready_for_delivery',
      createdAt: T0,
      pickedUpAt: T1,
      items: [
        {
          itemStatus: 'packaged',
          queuedAt: T2,
          washingStartedAt: T3,
          washedAt: T4,
          packagingStartedAt: T5,
          packagedAt: T6,
        },
      ],
      activityLogs: [
        { activityType: 'intake_confirmed', createdAt: T2 },
        { activityType: 'delivery_started', createdAt: T7 },
        { activityType: 'returned_from_delivery', createdAt: T8 },
        { activityType: 'intake_confirmed', createdAt: T8 },
        {
          activityType: 'delivery_driver_assigned',
          createdAt: T9,
        },
      ],
    };

    const keys = spineKeys(order);
    expect(keys).toContain('returned_from_delivery');
    expect(keys.filter((k) => k === 'delivery_scheduled').length).toBeGreaterThan(
      0,
    );
    expect(workshopCount(order)).toBe(1);
  });

  it('return from delivery shows en route separately from delivery point', () => {
    const order: TimingOrder = {
      status: 'ready_for_delivery',
      createdAt: T0,
      pickedUpAt: T1,
      items: [
        {
          itemStatus: 'packaged',
          queuedAt: T2,
          washingStartedAt: T3,
          washedAt: T4,
          packagingStartedAt: T5,
          packagedAt: T6,
        },
      ],
      activityLogs: [
        { activityType: 'intake_confirmed', createdAt: T2 },
        {
          activityType: 'delivery_driver_assigned',
          createdAt: '2026-01-01T14:30:00.000Z',
          metadata: { isInitialSchedule: true },
        },
        { activityType: 'delivery_started', createdAt: T7 },
        { activityType: 'returned_from_delivery', createdAt: T8 },
      ],
    };

    const keys = spineKeys(order);
    expect(keys).toContain('delivery_en_route');
    expect(keys).toContain('returned_from_delivery');
    expect(keys).not.toContain('delivery');
  });

  it('customer pickup then switch to driver ignores stale driver assignment', () => {
    const packAt = '2026-07-24T00:06:00.000Z';
    const staleAssign = '2026-07-24T00:14:00.000Z';
    const modeSwitch = '2026-09-02T14:29:00.000Z';
    const driverAssign = '2026-09-02T14:29:30.000Z';

    const order: TimingOrder = {
      status: 'ready_for_delivery',
      deliveryMode: 'driver',
      createdAt: T0,
      pickedUpAt: T1,
      items: [
        {
          itemStatus: 'packaged',
          queuedAt: T2,
          washingStartedAt: T3,
          washedAt: T4,
          packagingStartedAt: T5,
          packagedAt: packAt,
        },
      ],
      activityLogs: [
        { activityType: 'intake_confirmed', createdAt: T2 },
        {
          activityType: 'delivery_driver_assigned',
          createdAt: staleAssign,
          metadata: { isInitialSchedule: true },
        },
        {
          activityType: 'logistics_mode_changed',
          createdAt: modeSwitch,
          metadata: { deliveryMode: { from: 'customer', to: 'driver' } },
        },
        { activityType: 'delivery_driver_assigned', createdAt: driverAssign },
      ],
    };

    const model = buildOrderStageModel(order);
    const waitSegments = model.segments.filter(
      (s) => s.kind === 'spine' && s.stage.key === 'delivery_wait',
    );
    expect(waitSegments).toHaveLength(2);
    expect(waitSegments[0]?.kind === 'spine' && waitSegments[0].stage.logisticsMode).toBe(
      'customer',
    );
    expect(waitSegments[1]?.kind === 'spine' && waitSegments[1].stage.logisticsMode).toBe(
      'driver',
    );
    expect(
      model.segments.filter(
        (s) => s.kind === 'spine' && s.stage.key === 'delivery_scheduled',
      ).length,
    ).toBe(1);
  });
});
