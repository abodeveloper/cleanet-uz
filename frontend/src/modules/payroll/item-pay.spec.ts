import { describe, expect, it } from 'vitest';
import { itemPayOf } from './item-pay';
import type { CompensationPlan } from './types';

const plan = (over: object = {}) =>
  ({
    workerRole: 'washer',
    resolved: { workRatesEnabled: true },
    serviceRates: [{ serviceId: 'gilam', serviceName: 'Gilam', unitType: 'sq_meter', rate: 3000 }],
    ...over,
  }) as unknown as CompensationPlan;
const wash = { side: 'wash' as const, serviceId: 'gilam' };

describe('buyum uchun haq', () => {
  it('tarif × o‘lcham × ulush', () => {
    expect(itemPayOf(plan(), wash, { unitType: 'sq_meter', area: '6.50' })).toMatchObject({ amount: 19500, measure: 6.5 });
    expect(itemPayOf(plan(), wash, { unitType: 'sq_meter', area: '6', share: 0.5 })?.amount).toBe(9000);
    expect(itemPayOf(plan(), wash, { unitType: 'piece', quantity: 2 })?.amount).toBe(6000);
  });

  it('o‘lchanmagan buyumda faqat tarif', () => {
    expect(itemPayOf(plan(), wash, { unitType: 'sq_meter', area: null })).toMatchObject({ rate: 3000, measure: 0, amount: 0 });
  });

  it('qadoqlash tarifi yuvishniki bilan almashmaydi', () => {
    const pack = { side: 'pack' as const, serviceId: 'gilam' };
    expect(itemPayOf(plan(), pack, { unitType: 'sq_meter', area: '6' })).toBeNull();
    const dual = plan({ serviceRates: [{ serviceId: 'gilam', rate: 3000, packRate: 1000 }] });
    expect(itemPayOf(dual, pack, { unitType: 'sq_meter', area: '6' })?.amount).toBe(6000);
    expect(itemPayOf(plan({ workerRole: 'packager' }), pack, { unitType: 'sq_meter', area: '6' })?.amount).toBe(18000);
  });

  it('ishga haq yoqilmagan yoki tarif 0 — ko‘rsatilmaydi', () => {
    expect(itemPayOf(plan({ resolved: { workRatesEnabled: false } }), wash, { unitType: 'sq_meter', area: '6' })).toBeNull();
    expect(itemPayOf(plan(), { side: 'work', unitPay: 0 }, { unitType: 'kg', area: '2' })).toBeNull();
    expect(itemPayOf(plan(), { side: 'work', unitPay: 1500 }, { unitType: 'kg', area: '2' })?.amount).toBe(3000);
  });
});
