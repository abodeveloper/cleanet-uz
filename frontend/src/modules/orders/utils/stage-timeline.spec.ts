import { describe, expect, it } from 'vitest';
import { buildItemStageTimeline, buildOrderStageModel } from './stage-timeline-builder';
import type { TimingItem, TimingOrder } from './stage-timeline-types';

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

describe('yuvilgandan qadoqlashgacha: quritish, dazmol, navbat', () => {
  const row = (item: TimingItem, freezeAt?: string) =>
    Object.fromEntries(
      buildItemStageTimeline(item, { freezeAt }).map((x) => [x.key, x.ongoing ? 'now' : x.minutes]),
    );
  const washed: TimingItem = { itemStatus: 'washed', queuedAt: T0, washingStartedAt: T1, washedAt: T2 };
  const packed = { itemStatus: 'packaged', packagingStartedAt: T6, packagedAt: T7 };

  it('4 soat qurigan gilam navbatda 4 soat turgan emas', () => {
    // 10:00 yuvildi, 13:00 qurigan, 14:00 qadoqlashga olindi.
    expect(row({ ...washed, ...packed, dryReadyAt: T5 }, T7)).toMatchObject({ dry: 180, pack_queue: 60, pack: 60 });
  });

  it('erta olindi — quritish olingan paytgacha; quruq chiqqan — quritish yo‘q', () => {
    expect(row({ ...washed, ...packed, dryReadyAt: T9 }, T7)).toMatchObject({ dry: 240, pack_queue: 0 });
    const dry = row({ ...washed, ...packed, dryReadyAt: T2 }, T7);
    expect(dry.dry).toBeUndefined();
    expect(dry.pack_queue).toBe(240);
  });

  it('hali quriyapti — navbat qatori yo‘q; vaqti yo‘q, joyda tursa — olinguncha quriydi', () => {
    const later = new Date(Date.now() + 3_600_000).toISOString();
    expect(row({ ...washed, dryReadyAt: later })).toMatchObject({ dry: 'now' });
    expect(row({ ...washed, dryReadyAt: later }).pack_queue).toBeUndefined();
    expect(row({ ...washed, dryReadyAt: T2, dryingLocation: 'B' })).toMatchObject({ dry: 'now' });
  });

  it('dazmol kutayotgan parda qadoqlash navbatida emas; tugagach — navbat dazmoldan keyin', () => {
    const waiting = row({ ...washed, dryReadyAt: T3, afterWorkCount: 1 });
    expect(waiting).toMatchObject({ dry: 60, extra_work: 'now' });
    expect(waiting.pack_queue).toBeUndefined();
    expect(
      row({ ...washed, ...packed, dryReadyAt: T3, afterWorkCount: 1, afterWork: { startAt: T4, endAt: T5 } }, T7),
    ).toMatchObject({ dry: 60, extra_work: 120, pack_queue: 60 });
  });

  it('jurnaldan: har davr o‘z quritish vaqti bilan, bekor qilingan dazmol sanalmaydi', () => {
    const status = (toStatus: string, createdAt: string, metadata = {}) => ({
      activityType: 'item_status_changed', shortId: '1-1', toStatus, createdAt, metadata,
    });
    const work = (step: string, createdAt: string) => ({
      activityType: 'item_work', shortId: '1-1', createdAt, metadata: { step, work: 'Dazmol', leg: 'after_wash' },
    });
    const model = buildOrderStageModel({
      status: 'packaged',
      createdAt: T0,
      pickedUpAt: T0,
      items: [{ shortId: '1-1', itemStatus: 'packaged', afterWorkCount: 1 }],
      activityLogs: [
        { activityType: 'intake_confirmed', createdAt: T0 },
        status('queued', T0),
        status('washing', T1),
        status('washed', T2, { dryReadyAt: T3 }),
        work('start', T3),
        work('done', T4),
        work('undo', T4),
        work('start', T5),
        work('done', T6),
        status('packaging', T7),
        status('packaged', T8),
      ],
    });
    const rows = Object.fromEntries(model.segments.flatMap((x) => (x.kind === 'workshop' ? x.rows : [])).map((r) => [r.key, r.avgMinutes]));
    expect(rows).toEqual({ wash_queue: 60, wash: 60, dry: 60, extra_work: 180, pack_queue: 60, pack: 60 });
  });
});

describe('qurish vaqti o‘zgartirilgan buyum', () => {
  it('vaqtlar bo‘limi oxirgi aytilgan vaqtni oladi', () => {
    const status = (toStatus: string, createdAt: string, metadata = {}) => ({
      activityType: 'item_status_changed', shortId: '1-1', toStatus, createdAt, metadata,
    });
    const model = buildOrderStageModel({
      status: 'packaged',
      createdAt: T0,
      items: [{ shortId: '1-1', itemStatus: 'packaged' }],
      activityLogs: [
        { activityType: 'intake_confirmed', createdAt: T0 },
        status('queued', T0),
        status('washing', T1),
        status('washed', T2, { dryReadyAt: T3 }),
        {
          activityType: 'order_updated', shortId: '1-1', createdAt: T4,
          metadata: { changes: { dryReadyAt: { from: T3, to: T5 } } },
        },
        status('packaging', T6),
        status('packaged', T7),
      ],
    });
    const rows = Object.fromEntries(model.segments.flatMap((x) => (x.kind === 'workshop' ? x.rows : [])).map((r) => [r.key, r.avgMinutes]));
    expect(rows).toMatchObject({ dry: 180, pack_queue: 60 });
  });
});

describe('buildOrderStageModel', () => {
  it('bir buyum qadoqlandi, boshqasi ishda — tsex hali davom etyapti', () => {
    const model = buildOrderStageModel({
      status: 'washed',
      createdAt: T0,
      pickedUpAt: T0,
      items: [
        { itemStatus: 'packaged', queuedAt: T0, washingStartedAt: T1, washedAt: T2, packagingStartedAt: T3, packagedAt: T4 },
        { itemStatus: 'washed', queuedAt: T0, washingStartedAt: T1, washedAt: T2, dryReadyAt: T3 },
      ],
      activityLogs: [{ activityType: 'intake_confirmed', createdAt: T0 }],
    });
    const shop = model.segments.find((x) => x.kind === 'workshop');
    expect(shop?.kind === 'workshop' && shop.range).toMatchObject({ ongoing: true, endAt: null });
    expect(shop?.kind === 'workshop' && shop.rows.find((r) => r.key === 'pack_queue')).toMatchObject({
      doneCount: 1,
      ongoingCount: 1,
    });
  });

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
