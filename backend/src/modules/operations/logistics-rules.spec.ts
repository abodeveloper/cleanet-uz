import { readFileSync } from 'fs';
import { join } from 'path';
import {
  OrderFulfillmentMode,
  OrderIntakeReason,
  OrderLifecycleStatus,
  OrderLogisticsMode,
} from '../../common/enums';
import {
  driverPresence,
  driverTaskStep,
  isLate,
  isOnHand,
  legacyStage,
  logisticsAttention,
  type LogisticsOrderFacts,
} from './logistics-rules';

const base: LogisticsOrderFacts = {
  status: OrderLifecycleStatus.PENDING,
  fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
  pickupMode: OrderLogisticsMode.DRIVER,
  deliveryMode: OrderLogisticsMode.DRIVER,
  driverId: null,
  deliveryDriverId: null,
  pickupInVanAt: null,
  intakeReason: null,
  workshopReleasedAt: null,
  returnHandedAt: null,
  hasItemOutForDelivery: false,
};
const at = new Date('2026-10-22T08:00:00Z');

describe('driverTaskStep — haydovchi ekrani bilan bir xil qadam', () => {
  it("mijoz o'zi olib keladigan / o'zi oladigan buyurtma navbatga tushmaydi", () => {
    expect(
      driverTaskStep({ ...base, pickupMode: OrderLogisticsMode.CUSTOMER }),
    ).toBeNull();
    expect(
      driverTaskStep({
        ...base,
        status: OrderLifecycleStatus.READY_FOR_DELIVERY,
        deliveryMode: OrderLogisticsMode.CUSTOMER,
      }),
    ).toBeNull();
    expect(
      driverTaskStep({
        ...base,
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
      }),
    ).toBeNull();
  });

  it("olib kelish: navbat → tayinlangan → yo'lda → mashinada → topshirdi", () => {
    expect(driverTaskStep(base)?.step).toBe('pool');
    expect(driverTaskStep({ ...base, driverId: 'd' })?.step).toBe('assigned');
    const transit = {
      ...base,
      status: OrderLifecycleStatus.IN_TRANSIT,
      driverId: 'd',
    };
    expect(driverTaskStep(transit)?.step).toBe('en_route');
    expect(driverTaskStep({ ...transit, pickupInVanAt: at })?.step).toBe(
      'in_van',
    );
    expect(
      driverTaskStep({
        ...base,
        status: OrderLifecycleStatus.PENDING_INTAKE,
        intakeReason: OrderIntakeReason.PICKUP,
        driverId: 'd',
      })?.step,
    ).toBe('handed_over');
  });

  it("yetkazish: «Menda» va «Mashinada» ajraladi, qaytarilgani yo'qolmaydi", () => {
    const ready = { ...base, status: OrderLifecycleStatus.READY_FOR_DELIVERY };
    expect(driverTaskStep(ready)?.step).toBe('pool');
    expect(driverTaskStep({ ...ready, deliveryDriverId: 'd' })?.step).toBe(
      'assigned',
    );
    expect(
      driverTaskStep({
        ...ready,
        deliveryDriverId: 'd',
        workshopReleasedAt: at,
      })?.step,
    ).toBe('in_van');
    const out = {
      ...base,
      status: OrderLifecycleStatus.OUT_FOR_DELIVERY,
      deliveryDriverId: 'd',
    };
    expect(driverTaskStep({ ...out, hasItemOutForDelivery: true })?.step).toBe(
      'en_route',
    );
    expect(driverTaskStep(out)).toBeNull();
    expect(driverTaskStep({ ...out, returnHandedAt: at })?.step).toBe(
      'returning',
    );
  });

  it("eski uch bosqich va «qo'lida» belgisi", () => {
    const inVan = driverTaskStep({
      ...base,
      status: OrderLifecycleStatus.READY_FOR_DELIVERY,
      deliveryDriverId: 'd',
      workshopReleasedAt: at,
    })!;
    expect(legacyStage(inVan)).toBe('assigned');
    expect(isOnHand(inVan)).toBe(true);
    const assigned = driverTaskStep({ ...base, driverId: 'd' })!;
    expect(isOnHand(assigned)).toBe(false);
  });

  it("haydovchi filtri ham AYNAN shu maydonlarga qaraydi (ikkinchi qoida yo'q)", () => {
    const src = readFileSync(
      join(__dirname, '../orders/order-query.service.ts'),
      'utf8',
    );
    const start = src.indexOf('applyDriverTasksPhaseFilter(\n    qb:');
    const body = src.slice(start, src.indexOf('\n  }\n', start));
    for (const field of [
      'order.pickupMode',
      'order.deliveryMode',
      'order.pickupInVanAt',
      'order.intakeReason',
      'order.workshopReleasedAt',
      'order.returnHandedAt',
      'order.fulfillmentMode',
    ]) {
      expect(body).toContain(field);
    }
  });
});

describe('driverPresence — taxmin emas, fakt', () => {
  const none = {
    checkedInAt: null,
    checkedOutAt: null,
    vehicleOpen: false,
    activityToday: false,
    onHand: 0,
  };

  it("hech qanday belgi bo'lmasa — ishda emas (faqat tayinlangan buyurtma ham)", () => {
    expect(driverPresence(none).presence).toBe('off');
  });

  it('kelgan / mashina olgan / bugun amal qilgan — ishda', () => {
    expect(driverPresence({ ...none, checkedInAt: at }).source).toBe(
      'attendance',
    );
    expect(driverPresence({ ...none, vehicleOpen: true }).source).toBe(
      'vehicle',
    );
    expect(driverPresence({ ...none, activityToday: true }).source).toBe(
      'activity',
    );
  });

  it("ketgan — «ketdi», lekin qo'lida gilam bo'lsa ishda", () => {
    const left = {
      ...none,
      checkedInAt: at,
      checkedOutAt: at,
      activityToday: true,
    };
    expect(driverPresence(left).presence).toBe('left');
    expect(driverPresence({ ...left, onHand: 1 }).presence).toBe('working');
  });
});

describe("logisticsAttention — amal ro'yxati", () => {
  const now = new Date('2026-10-22T10:00:00Z');
  const ago = (m: number) => new Date(now.getTime() - m * 60_000);
  const limits = {
    inVanMinutes: 120,
    handoverMinutes: 30,
    enRouteMinutes: 120,
    signalMinutes: 15,
  };
  const order = (
    n: number,
    over: Partial<
      Parameters<typeof logisticsAttention>[0]['queue'][number]
    > = {},
  ) => ({
    orderId: `o${n}`,
    orderNumber: n,
    customerName: 'Mijoz',
    phase: 'pickup' as const,
    step: 'pool' as const,
    since: null,
    deadlineAt: null,
    overdue: false,
    /** Testlar odatiy — koordinata BOR; yo‘qligi alohida beriladi. */
    hasCoords: true,
    ...over,
  });
  const driver = (
    over: Partial<
      Parameters<typeof logisticsAttention>[0]['drivers'][number]
    > = {},
  ) => ({
    id: 'd1',
    name: 'Bekzod',
    phone: '+998',
    presence: 'working' as const,
    lastSeenAt: null,
    orders: [],
    ...over,
  });

  it("yo'lga chiqib muddatda yetib kelmagan — «mijozga yetib bormadi»; yetib kelgani sanalmaydi", () => {
    const stuck = logisticsAttention({
      now,
      limits,
      queue: [],
      drivers: [
        driver({ orders: [order(4, { step: 'en_route', since: ago(130) })] }),
      ],
    });
    expect(stuck).toEqual([
      expect.objectContaining({ kind: 'stuck_en_route', minutes: 130 }),
    ]);
    // Yetib kelgan (eshikda ishlayapti) — yo'lda qotib qolgan emas.
    expect(
      logisticsAttention({
        now,
        limits,
        queue: [],
        drivers: [
          driver({
            orders: [order(4, { step: 'en_route', since: ago(130), arrived: true })],
          }),
        ],
      }),
    ).toEqual([]);
    // Chegaradan oldin — hech narsa.
    expect(
      logisticsAttention({
        now,
        limits,
        queue: [],
        drivers: [driver({ orders: [order(4, { step: 'en_route', since: ago(60) })] })],
      }),
    ).toEqual([]);
  });

  it("hech narsa bo'lmasa — bo'sh", () => {
    expect(
      logisticsAttention({
        now,
        limits,
        queue: [order(1)],
        drivers: [driver()],
      }),
    ).toEqual([]);
  });

  it('koordinatasiz buyurtma — warn', () => {
    const r = logisticsAttention({
      now,
      limits,
      queue: [order(9, { hasCoords: false })],
      drivers: [driver()],
    });
    expect(r).toEqual([
      expect.objectContaining({
        kind: 'missing_coords',
        severity: 'warn',
        orderNumber: 9,
      }),
    ]);
  });

  it('kechikkan haydovchisiz buyurtma birinchi, kechikish daqiqasi bilan', () => {
    const r = logisticsAttention({
      now,
      limits,
      queue: [order(1, { overdue: true, deadlineAt: ago(90) })],
      drivers: [
        driver({ orders: [order(2, { step: 'in_van', since: ago(200) })] }),
      ],
    });
    expect(r.map((x) => x.kind)).toEqual([
      'unassigned_overdue',
      'stuck_in_van',
    ]);
    expect(r[0].minutes).toBe(90);
  });

  it("ishda bo'lmagan haydovchidagi buyurtmalar bitta band bo'lib chiqadi", () => {
    const r = logisticsAttention({
      now,
      limits,
      queue: [],
      drivers: [
        driver({
          presence: 'off',
          orders: [
            order(3, { step: 'assigned' }),
            order(4, { step: 'assigned' }),
          ],
        }),
      ],
    });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ kind: 'absent_holds', orderNumbers: [3, 4] });
  });

  it("chegaradan oldin band yo'q; qabul kutish va signal chegarasi sozlamadan", () => {
    const base = {
      now,
      limits,
      queue: [],
    };
    expect(
      logisticsAttention({
        ...base,
        drivers: [
          driver({
            orders: [order(5, { step: 'handed_over', since: ago(20) })],
          }),
        ],
      }),
    ).toEqual([]);
    const r = logisticsAttention({
      ...base,
      drivers: [
        driver({
          lastSeenAt: ago(40),
          orders: [
            order(5, { step: 'handed_over', since: ago(45) }),
            order(6, { step: 'en_route', since: ago(10) }),
          ],
        }),
      ],
    });
    expect(r.map((x) => x.kind)).toEqual(['stuck_handover', 'signal_lost']);
  });

  it('faqat sexga topshirilgan buyurtma bo‘lsa «signal yo‘q» emas — kuzatuv to‘xtagan', () => {
    const r = logisticsAttention({
      now,
      limits,
      queue: [],
      drivers: [
        driver({
          lastSeenAt: ago(90),
          orders: [order(5, { step: 'handed_over', since: ago(45) })],
        }),
      ],
    });
    expect(r.map((x) => x.kind)).toEqual(['stuck_handover']);
  });

  it("kuzatuv umuman bo'lmasa (bugun joy yo'q) — signal bandi chiqmaydi", () => {
    const r = logisticsAttention({
      now,
      limits,
      queue: [],
      drivers: [
        driver({ orders: [order(6, { step: 'en_route', since: ago(5) })] }),
      ],
    });
    expect(r).toEqual([]);
  });
});

describe("isLate — vaqt o'tgani faqat mijoz oldidagi ish qolganda", () => {
  const now = new Date('2026-10-22T10:00:00Z');
  const past = new Date('2026-10-22T08:00:00Z');
  const pickup = (step: string) =>
    ({ phase: 'pickup', step, driverId: 'd' }) as never;
  const delivery = (step: string) =>
    ({ phase: 'delivery', step, driverId: 'd' }) as never;
  it("olib kelish: mijozga yetib bormagan bo'lsa kechikkan, gilam olingach — yo'q", () => {
    expect(isLate(pickup('en_route'), past, now)).toBe(true);
    expect(isLate(pickup('pool'), past, now)).toBe(true);
    expect(isLate(pickup('in_van'), past, now)).toBe(false);
    expect(isLate(pickup('handed_over'), past, now)).toBe(false);
  });
  it("yetkazish: qaytarilgani kechikkan emas; vaqt kelmagan bo'lsa hech biri", () => {
    expect(isLate(delivery('in_van'), past, now)).toBe(true);
    expect(isLate(delivery('returning'), past, now)).toBe(false);
    expect(
      isLate(delivery('en_route'), new Date('2026-10-22T11:00:00Z'), now),
    ).toBe(false);
    expect(isLate(delivery('en_route'), null, now)).toBe(false);
  });
});
