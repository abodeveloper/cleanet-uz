import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import {
  driverFlowStep,
  driverRemainingStops,
  driverVanCounts,
  driverWorkshopLoadVisible,
  firstRouteStop,
  isDriverDayDone,
  legacyDriverTaskHref,
} from './driver-now';

const read = (f: string) => readFileSync(join(__dirname, '../../../', f), 'utf8');

describe('haydovchi «Hozir» ekrani', () => {
  it('eski havolalar yo‘qolmaydi: har bosqich yangi joyiga boradi', () => {
    expect(legacyDriverTaskHref(null, null, null)).toBeNull();
    expect(legacyDriverTaskHref('route', null, null)).toBe('/tasks');
    expect(legacyDriverTaskHref('delivery', null, null)).toBe('/tasks/plan?day=queue');
    expect(legacyDriverTaskHref('pickup', 'pool', null)).toBe('/tasks/plan?day=queue');
    expect(legacyDriverTaskHref('pickup', 'assigned', null)).toBe('/tasks/plan');
    expect(legacyDriverTaskHref('delivery', 'in_van', null)).toBe('/tasks?tab=van');
    expect(legacyDriverTaskHref('pickup', 'en_route', null)).toBe('/tasks?tab=van');
    expect(legacyDriverTaskHref('pickup', 'picked_up', null)).toBe('/my-work');
    expect(legacyDriverTaskHref('delivery', 'delivered', null)).toBe('/my-work?tab=delivered');
    expect(legacyDriverTaskHref(null, null, 'map')).toBe('/tasks/plan?view=map');
  });

  it('mashinadagi son — jismoniy yuk: yo‘ldagi yetkazish ham, olib kelish en_route emas', () => {
    // 2 ta yetkazish yuklangan, bittasiga yo‘lga chiqildi → hali ikkalasi mashinada.
    expect(
      driverVanCounts({ pickup: { in_van: 0, en_route: 0 }, delivery: { in_van: 1, en_route: 1 } }),
    ).toEqual({ pickup: 0, delivery: 2, total: 2 });
    // Olib kelishga ketayotgan (`en_route`) hali yuk emas — faqat in_van.
    expect(
      driverVanCounts({ pickup: { in_van: 2, en_route: 1 }, delivery: { in_van: 3, en_route: 0 } }),
    ).toEqual({ pickup: 2, delivery: 3, total: 5 });
    expect(driverVanCounts(undefined)).toEqual({ pickup: 0, delivery: 0, total: 0 });
  });

  it('qolgan manzilga sex kirmaydi, hozirgi mijoz kiradi', () => {
    expect(driverRemainingStops(['workshop', 'delivery:1', 'pickup:2'], false)).toBe(2);
    expect(driverRemainingStops(['delivery:1'], true)).toBe(2);
  });

  it('yuklashda «Hozir» — sex + olinadiganlar; mashinadagilar emas', () => {
    const entries = [
      { key: 'workshop', kind: 'workshop' },
      { key: 'delivery:a', kind: 'in_van' },
      { key: 'delivery:b', kind: 'held' },
      { key: 'pickup:d', kind: 'pickup' },
    ];
    expect(
      driverWorkshopLoadVisible(entries, {
        isWorkshop: (e) => e.kind === 'workshop',
        isPendingLoad: (e) => e.kind === 'held',
      }).map((e) => e.key),
    ).toEqual(['workshop', 'delivery:b']);
  });

  it('bosqichlar: yuklash → reys → yo‘lda → sexga → tugadi', () => {
    const base = { dutyActive: true, tripMode: 'plan' as const, hasActive: false, toLoad: 0, order: [] as string[], vanPickups: 0 };
    expect(driverFlowStep({ ...base, dutyActive: false, order: ['pickup:1'] })).toBe('off');
    expect(driverFlowStep({ ...base, toLoad: 2, order: ['workshop', 'delivery:1'] })).toBe('load');
    expect(driverFlowStep({ ...base, order: ['delivery:1'] })).toBe('route');
    expect(driverFlowStep({ ...base, tripMode: 'live', order: ['delivery:1'] })).toBe('road');
    expect(driverFlowStep({ ...base, tripMode: 'live', hasActive: true })).toBe('road');
    expect(driverFlowStep({ ...base, tripMode: 'live', order: ['workshop'], vanPickups: 2 })).toBe('return');
    expect(driverFlowStep({ ...base, tripMode: 'returning', order: ['pickup:1'] })).toBe('return');
    expect(driverFlowStep(base)).toBe('done');
  });

  it('yo‘lga chiqish birinchi MIJOZga, sex o‘tkazib yuboriladi', () => {
    expect(firstRouteStop(['workshop', 'pickup:7'])).toEqual({ phase: 'pickup', orderId: '7' });
    expect(firstRouteStop(['delivery:9'])).toEqual({ phase: 'delivery', orderId: '9' });
    expect(firstRouteStop([])).toBeNull();
  });

  it('kun faqat hamma ish tugaganda yakunlanadi', () => {
    const base = { dutyActive: true, hasActive: false, routeCount: 0, vanCount: 0 };
    expect(isDriverDayDone(base)).toBe(true);
    expect(isDriverDayDone({ ...base, vanCount: 1 })).toBe(false);
    expect(isDriverDayDone({ ...base, routeCount: 1 })).toBe(false);
    expect(isDriverDayDone({ ...base, hasActive: true })).toBe(false);
    expect(isDriverDayDone({ ...base, dutyActive: false })).toBe(false);
  });

  it('bosh sahifa «Hozir» ga aralashmaydi, menyuda alohida turadi', () => {
    const access = read('lib/role-access.ts');
    expect(access).toContain("labelKey: 'nav.dashboard'");
    expect(access).toContain("labelKey: 'nav.driverNow'");
    expect(access).toContain("labelKey: 'nav.driverPlan'");
    const now = read('pages/tasks/DriverNowView.tsx');
    expect(now).not.toContain('DriverDashboard');
  });

  it('tur tablari qaytmaydi', () => {
    expect(read('pages/TasksPage.tsx')).not.toContain('pickupStages');
  });
});

describe('kechadan mashinada qolgan gilam', () => {
  it('birinchi ish — sexga topshirish', () => {
    expect(
      driverFlowStep({
        dutyActive: true,
        tripMode: 'plan',
        hasActive: false,
        toLoad: 3,
        order: ['pickup:1'],
        vanPickups: 1,
        overnightVan: 1,
      }),
    ).toBe('return');
    // Mashinadagi yuk safarni «jonli» tiklaydi — baribir avval topshirish.
    expect(
      driverFlowStep({
        dutyActive: true,
        tripMode: 'live',
        hasActive: false,
        toLoad: 0,
        order: ['pickup:1'],
        vanPickups: 1,
        overnightVan: 1,
      }),
    ).toBe('return');
  });
});
