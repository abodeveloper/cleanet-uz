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
  it('mijoz o‘zi olib ketadi: tsexda ishlanayotganda «olib ketishi kutilmoqda» yo‘q', () => {
    const order = (status: string, packagedAt: string | null): TimingOrder => ({
      status,
      deliveryMode: 'customer',
      createdAt: T0,
      pickedUpAt: T1,
      items: [{ itemStatus: status, queuedAt: T1, washingStartedAt: T2, washedAt: T3, packagedAt }],
      activityLogs: [{ activityType: 'intake_confirmed', createdAt: T1 }],
    });
    expect(spineKeys(order('washed', null))).not.toContain('delivery_wait');
    expect(spineKeys(order('packaged', T4))).toContain('delivery_wait');
  });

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

  it('qayta yuvishda BIRINCHI sex tsikli jurnaldan tiklanadi', () => {
    /*
     * Qayta yuvishga qaytarilganda buyumning yuvish/qadoqlash
     * ustunlari TOZALANADI va `queued_at` qaytadan yoziladi — xom
     * ustunlarda faqat 2-tsikl qoladi. Ilgari timeline birinchi
     * tsiklni shu ustunlardan tiklashga urinar va u butunlay
     * yo'qolardi: ekranda faqat «Sex (2-tsikli)» ko'rinardi.
     */
    const order: TimingOrder = {
      status: 'packaged',
      createdAt: T0,
      pickedUpAt: T1,
      items: [
        {
          shortId: '35-2',
          itemStatus: 'packaged',
          // Faqat 2-tsikl izlari: 1-tsiklniki o'chirilgan.
          queuedAt: T8,
          washingStartedAt: T8,
          washedAt: T9,
          packagingStartedAt: T9,
          packagedAt: T9,
        },
      ],
      activityLogs: [
        { activityType: 'intake_confirmed', createdAt: T2 },
        // 1-TSIKL — faqat jurnalda qolgan.
        {
          activityType: 'item_status_changed',
          shortId: '35-2',
          toStatus: 'queued',
          createdAt: T2,
        },
        {
          activityType: 'item_status_changed',
          shortId: '35-2',
          toStatus: 'washing',
          createdAt: T3,
        },
        {
          activityType: 'item_status_changed',
          shortId: '35-2',
          toStatus: 'washed',
          createdAt: T4,
        },
        {
          activityType: 'item_status_changed',
          shortId: '35-2',
          toStatus: 'packaging',
          createdAt: T5,
        },
        {
          activityType: 'item_status_changed',
          shortId: '35-2',
          toStatus: 'packaged',
          createdAt: T6,
        },
        { activityType: 'delivery_started', createdAt: T7 },
        { activityType: 'returned_from_delivery', createdAt: T7 },
        {
          activityType: 'intake_confirmed',
          createdAt: T8,
          metadata: { disposition: 'rewash' },
        },
        // 2-TSIKL.
        {
          activityType: 'item_status_changed',
          shortId: '35-2',
          toStatus: 'queued',
          createdAt: T8,
        },
        {
          activityType: 'item_status_changed',
          shortId: '35-2',
          toStatus: 'packaged',
          createdAt: T9,
        },
      ],
    };

    const model = buildOrderStageModel(order);
    const cycles = model.segments.filter((s) => s.kind === 'workshop');
    expect(cycles).toHaveLength(2);

    const first = cycles[0];
    expect(first.kind === 'workshop' && first.cycleIndex).toBe(0);
    // Birinchi tsikl ichida yuvish va qadoqlash bosqichlari ko'rinsin —
    // xom ustunlardan ular umuman chiqmasdi.
    const firstRows =
      first.kind === 'workshop' ? first.rows.map((r) => r.key) : [];
    expect(firstRows).toContain('wash');
    expect(firstRows).toContain('pack');
    // Va oynasi qaytarilishdan oldin yopilsin.
    const range = first.kind === 'workshop' ? first.range : null;
    expect(range?.startAt).toBe(T2);
    expect(range?.endAt).toBe(T6);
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
