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
  isOnHand,
  legacyStage,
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
