import { describe, expect, it } from 'vitest';
import { isDutyActive } from '@/modules/dispatch';
import {
  driverRouteTabKey,
  shouldShowDriverTripBar,
} from './driver-trip';
import { canAccessOperationsBoards, canAccessRoute, getNavItems, isNavGroup } from '@/lib/role-access';
import { driverDutyPending } from '@/modules/operations';
import type { LogisticsDriver } from '@/modules/operations';

describe('driverRouteTabKey — reja / reys / keyingi safar', () => {
  it('safar yo‘q yoki reja — «Bugungi reja»', () => {
    expect(driverRouteTabKey('plan')).toBe('tasks.driver.routeTabPlan');
    expect(driverRouteTabKey(null)).toBe('tasks.driver.routeTabPlan');
    expect(driverRouteTabKey(undefined)).toBe('tasks.driver.routeTabPlan');
  });

  it('yo‘lda yoki to‘xtagan — «Bugungi reys»', () => {
    expect(driverRouteTabKey('live')).toBe('tasks.driver.routeTab');
    expect(driverRouteTabKey('paused')).toBe('tasks.driver.routeTab');
  });

  it('sexga qaytayotgan — «Keyingi safar»', () => {
    expect(driverRouteTabKey('returning')).toBe('tasks.driver.routeTabNext');
  });
});

describe('shouldShowDriverTripBar — ish kuni ochilmaganda bo‘sh safar yo‘q', () => {
  it('ochiq safar doim ko‘rinadi', () => {
    expect(shouldShowDriverTripBar({ dutyActive: false, hasTrip: true })).toBe(true);
  });

  it('bo‘sh «hali boshlanmagan» faqat ish kunida', () => {
    expect(shouldShowDriverTripBar({ dutyActive: true, hasTrip: false })).toBe(true);
    expect(shouldShowDriverTripBar({ dutyActive: false, hasTrip: false })).toBe(false);
  });
});

describe('isDutyActive', () => {
  it('boshlangan va tugamagan', () => {
    expect(isDutyActive({ startedAt: '2026-10-30T04:00:00Z', endedAt: null })).toBe(true);
  });

  it('boshlanmagan yoki tugagan — yo‘q', () => {
    expect(isDutyActive({ startedAt: null, endedAt: null })).toBe(false);
    expect(isDutyActive({ startedAt: '2026-10-30T04:00:00Z', endedAt: '2026-10-30T12:00:00Z' })).toBe(
      false,
    );
    expect(isDutyActive(undefined)).toBe(false);
  });
});

describe('korxona logistikasi — haydovchiga yopiq', () => {
  it('marshrut va menyu yo‘q', () => {
    expect(canAccessOperationsBoards('driver')).toBe(false);
    expect(canAccessRoute('driver', '/operations/logistics')).toBe(false);
    expect(canAccessRoute('driver', '/operations/logistics/map')).toBe(false);
    const hrefs = getNavItems('driver').flatMap((e) =>
      isNavGroup(e) ? e.children.map((c) => c.to) : [e.to],
    );
    expect(hrefs.some((h) => h.startsWith('/operations/logistics'))).toBe(false);
  });
});

describe('driverDutyPending — ishda ko‘rinadi, lekin onDuty emas', () => {
  const base = {
    workerId: 'd1',
    workerName: 'Ali',
    phone: '',
    presence: 'working' as const,
    presenceSource: 'vehicle' as const,
    checkedInAt: null,
    checkedOutAt: null,
    vehicle: null,
    steps: {
      pickupAssigned: 0,
      pickupEnRoute: 0,
      pickupInVan: 0,
      pickupHandedOver: 0,
      deliveryAssigned: 0,
      deliveryInVan: 0,
      deliveryEnRoute: 0,
      deliveryReturning: 0,
    },
    location: null,
    doneToday: 0,
    onHand: 0,
    status: 'idle' as const,
    totalActive: 0,
    overdue: 0,
    pickup: { assigned: 0, enRoute: 0, orders: [] },
    delivery: { assigned: 0, enRoute: 0, overdue: 0, orders: [] },
  } satisfies LogisticsDriver;

  it('onDuty false — ogohlantirish', () => {
    expect(driverDutyPending({ ...base, onDuty: false })).toBe(true);
  });

  it('onDuty true yoki noma’lum (eski server) — jim', () => {
    expect(driverDutyPending({ ...base, onDuty: true })).toBe(false);
    expect(driverDutyPending(base)).toBe(false);
  });
});
