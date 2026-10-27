import { describe, expect, it } from 'vitest';
import type { DriverRoadOrder } from '../types';
import { driverStopPlan } from './stop-plan';

const o = (
  orderNumber: number,
  over: Partial<DriverRoadOrder> = {},
): DriverRoadOrder => ({
  id: `o${orderNumber}`,
  orderNumber,
  phase: 'delivery',
  stage: 'in_van',
  customerName: null,
  customerLat: null,
  customerLng: null,
  arrivedAt: null,
  deliveryStopRank: null,
  ...over,
});

describe('driverStopPlan — hozir qayerga, keyin qaysilari', () => {
  it('yo‘ldagi buyurtma — hozirgi; qolgani reys tartibida, olib ketilganlar oxirida', () => {
    const plan = driverStopPlan([
      o(5, { phase: 'pickup', stage: 'in_van' }),
      o(3, { deliveryStopRank: 2 }),
      o(7, { stage: 'en_route' }),
      o(4, { deliveryStopRank: 1 }),
    ]);
    expect(plan.current?.orderNumber).toBe(7);
    expect(plan.atCustomer).toBe(false);
    // #5 — mijozdan olingan, sexga ketyapti: «keyin» manzil emas.
    expect(plan.next.map((x) => x.orderNumber)).toEqual([4, 3]);
    expect(plan.carrying.map((x) => x.orderNumber)).toEqual([5]);
    expect(plan.ambiguous).toBe(false);
  });

  it('yetib kelgan bo‘lsa — «mijoz oldida»', () => {
    const plan = driverStopPlan([
      o(7, { stage: 'en_route', arrivedAt: '2026-10-27T09:00:00Z' }),
    ]);
    expect(plan.atCustomer).toBe(true);
  });

  it('bir nechta «Yo‘lda» (qoidadan oldingi holat) — tizim tanlamaydi', () => {
    const plan = driverStopPlan([
      o(1, { stage: 'en_route', phase: 'pickup' }),
      o(2, { stage: 'en_route', phase: 'pickup' }),
    ]);
    expect(plan.current).toBeNull();
    expect(plan.ambiguous).toBe(true);
    expect(plan.next).toHaveLength(2);
  });

  it('skrinshotdagi holat: #3 ga ketyapti, #1 allaqachon olingan — «keyin» bo‘sh', () => {
    const plan = driverStopPlan([
      o(1, { phase: 'pickup', stage: 'in_van' }),
      o(3, { phase: 'pickup', stage: 'en_route' }),
    ]);
    expect(plan.current?.orderNumber).toBe(3);
    expect(plan.next).toEqual([]);
    expect(plan.carrying.map((x) => x.orderNumber)).toEqual([1]);
  });
});
