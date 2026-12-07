import {
  OrderFulfillmentMode,
  OrderType,
  ServiceFulfillmentScope,
  ServiceUnitType,
} from '../../common/enums';
import { customerLeadDays } from '../../common/utils/promise-deadline.util';
import { CustomerAppService } from './customer-app.service';

/** Mijoz tanlagan «Tezkor» — server faqat taklif qilingan holatda qabul qiladi. */
const base = {
  unitType: ServiceUnitType.SQ_METER,
  fulfillmentScope: ServiceFulfillmentScope.BOTH,
  onSitePricePerUnit: null,
  translations: {},
};
const services = [
  { ...base, id: 'carpet', name: 'Gilam yuvish', pricePerUnit: '11000', expressPricePerUnit: '16000' },
  { ...base, id: 'quilt', name: 'Ko‘rpa yuvish', pricePerUnit: '40000', expressPricePerUnit: null },
  { ...base, id: 'same', name: 'Parda yuvish', pricePerUnit: '20000', expressPricePerUnit: '20000' },
];

async function typeOf(
  serviceIds: string[],
  fulfillmentMode: OrderFulfillmentMode | null = OrderFulfillmentMode.WORKSHOP,
  orderType: OrderType | null | undefined = OrderType.EXPRESS,
) {
  const svc = Object.create(CustomerAppService.prototype) as Record<string, unknown>;
  svc.activeServices = () => Promise.resolve(services);
  const r = await (
    svc as unknown as {
      requestServices(c: string, i: unknown): Promise<{ orderType: string | null; services: unknown[] }>;
    }
  ).requestServices('co', { serviceIds, fulfillmentMode, orderType });
  expect(r.services).toHaveLength(serviceIds.length);
  return r.orderType;
}

describe('So‘rovdagi buyurtma turi', () => {
  it('tezkor narxi bor xizmat tanlansa saqlanadi', async () => {
    expect(await typeOf(['carpet'])).toBe('express');
    expect(await typeOf(['carpet', 'quilt'])).toBe('express');
    expect(await typeOf(['carpet'], OrderFulfillmentMode.WORKSHOP, OrderType.STANDARD)).toBe('standard');
  });

  it('tezkor narxi yo‘q yoki standartga teng — tur yozilmaydi', async () => {
    expect(await typeOf(['quilt'])).toBeNull();
    expect(await typeOf(['same'])).toBeNull();
    expect(await typeOf([])).toBeNull();
  });

  it('joyida yuvishda, turi noma’lumda va eski Kabinetda — yo‘q', async () => {
    expect(await typeOf(['carpet'], OrderFulfillmentMode.ON_SITE)).toBeNull();
    expect(await typeOf(['carpet'], null)).toBeNull();
    expect(await typeOf(['carpet'], OrderFulfillmentMode.WORKSHOP, null)).toBeNull();
  });
});

describe('Mijozga aytiladigan muddat', () => {
  it('tezkor standartdan uzoq bo‘lmaydi; avtomatik muddat o‘chiq — kun yo‘q', () => {
    const timingRules = { standard_lead_days: 2, express_lead_days: 5 };
    expect(customerLeadDays({ timingRules }, OrderType.STANDARD)).toBe(2);
    expect(customerLeadDays({ timingRules }, OrderType.EXPRESS)).toBe(2);
    expect(customerLeadDays({ timingRules, autoPromiseEnabled: false }, OrderType.EXPRESS)).toBeNull();
  });
});
