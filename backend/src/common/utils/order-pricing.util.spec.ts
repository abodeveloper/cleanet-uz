import * as fs from 'fs';
import * as path from 'path';
import { OrderFulfillmentMode, OrderType, ServiceUnitType } from '../enums';
import {
  catalogUnitPrice,
  catalogUnitPriceField,
  computeItemLineTotal,
  resolveItemUnitPrice,
} from './order-pricing.util';

/**
 * Tezkor narx (rahbar, 2026-12-01) — faqat SEXDAGI tezkor buyurtmada.
 * Buyurtma bor joyda `order` ning o'zi beriladi (tur + bajarish turi).
 */
describe('katalog narxi — tezkor buyurtma', () => {
  const service = {
    pricePerUnit: '15000.00',
    onSitePricePerUnit: '25000.00',
    expressPricePerUnit: '22000.00',
    unitType: ServiceUnitType.SQ_METER,
  };
  const workshop = OrderFulfillmentMode.WORKSHOP;

  it('sexdagi tezkor — tezkor narx; standart va faqat rejim berilsa — asosiy', () => {
    expect(
      catalogUnitPrice(service, {
        fulfillmentMode: workshop,
        orderType: OrderType.EXPRESS,
      }),
    ).toBe(22000);
    expect(
      catalogUnitPrice(service, {
        fulfillmentMode: workshop,
        orderType: OrderType.STANDARD,
      }),
    ).toBe(15000);
    expect(catalogUnitPrice(service, workshop)).toBe(15000);
  });

  it('joyida yuvishda tur yo‘q — tezkor narx qo‘llanmaydi', () => {
    expect(
      catalogUnitPrice(service, {
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
        orderType: OrderType.EXPRESS,
      }),
    ).toBe(25000);
  });

  it('tezkor narxi kiritilmagan — standart narx', () => {
    expect(
      catalogUnitPrice(
        { ...service, expressPricePerUnit: null },
        { fulfillmentMode: workshop, orderType: OrderType.EXPRESS },
      ),
    ).toBe(15000);
  });

  it('qator summasi buyurtmaning o‘zidan; kelishuv narxi ustun', () => {
    const order = { fulfillmentMode: workshop, orderType: OrderType.EXPRESS };
    const item = { area: '2', unitPrice: null };
    expect(computeItemLineTotal(item, service, null, 's1', order)).toBe(44000);
    expect(
      computeItemLineTotal(
        item,
        service,
        [{ serviceId: 's1', unitPrice: '18000' }],
        's1',
        order,
      ),
    ).toBe(36000);
  });
});

/**
 * Sexda va joyida narx har xil bo'ladi. Katalogdan narx o'qiydigan har joy
 * buyurtma REJIMINI hisobga olishi shart — aks holda joyida yuvish jimgina
 * sex narxida baholanadi.
 */
describe('katalog narxi — bajarish turi bo‘yicha', () => {
  const service = {
    pricePerUnit: '15000.00',
    onSitePricePerUnit: '22000.00',
    unitType: ServiceUnitType.SQ_METER,
  };

  it('joyida yuvishda joyida narxi, sexda — asosiy narx', () => {
    expect(catalogUnitPrice(service, OrderFulfillmentMode.ON_SITE)).toBe(22000);
    expect(catalogUnitPrice(service, OrderFulfillmentMode.WORKSHOP)).toBe(
      15000,
    );
  });

  it('joyida narxi bo‘sh bo‘lsa sex narxi ishlatiladi', () => {
    const plain = { ...service, onSitePricePerUnit: null };
    expect(catalogUnitPrice(plain, OrderFulfillmentMode.ON_SITE)).toBe(15000);
  });

  it('qator summasi va API maydoni ham rejimga ergashadi', () => {
    const item = { area: '2', unitPrice: null };
    expect(
      computeItemLineTotal(
        item,
        service,
        null,
        's1',
        OrderFulfillmentMode.ON_SITE,
      ),
    ).toBe(44000);
    expect(catalogUnitPriceField(service, OrderFulfillmentMode.ON_SITE)).toBe(
      '22000.00',
    );
  });

  it('muzlatilgan buyum narxi katalogdan ustun', () => {
    const item = { area: '2', unitPrice: '10000.00' };
    expect(
      computeItemLineTotal(
        item,
        service,
        null,
        's1',
        OrderFulfillmentMode.ON_SITE,
      ),
    ).toBe(20000);
  });

  it('API javobida xom pricePerUnit katalog narxi bo‘lib yuborilmaydi', () => {
    // Tekis maydonlar (`catalogUnitPrice`, `servicePricePerUnit`) serverda
    // rejim bo'yicha hal qilinadi — mijoz ularni qayta tanlamaydi.
    const dir = path.join(__dirname, '../../modules/orders');
    const offenders = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))
      .filter((f) =>
        /(catalogUnitPrice|servicePricePerUnit|pricePerUnit):\s*item\.service\??\.pricePerUnit/.test(
          fs.readFileSync(path.join(dir, f), 'utf8'),
        ),
      );
    expect(offenders).toEqual([]);
  });
});

describe('qo‘shimcha ish buyumga — narx (2026-12-10)', () => {
  const service = { id: 's', pricePerUnit: '15000.00', unitType: ServiceUnitType.SQ_METER };
  const collect = { serviceId: 's', addonId: 'c', name: 'Yig‘ib olish', price: '1000.00', leg: 'pickup' as const };
  const order = { fulfillmentMode: OrderFulfillmentMode.WORKSHOP, serviceAddons: [collect] };
  const overrides = [{ serviceId: 's', unitPrice: '13000.00' }]; // 12 000 kelishuv + 1 000 ish

  it('ish aytilmagan buyum kelishilgan narxdan ishni chiqaradi', () => {
    expect(resolveItemUnitPrice({ addons: [] }, service, overrides, 's', order)).toBe(12000);
    expect(resolveItemUnitPrice({ addons: [collect] }, service, overrides, 's', order)).toBe(13000);
  });

  it('katalog narxida ham — buyumning o‘zi', () => {
    expect(resolveItemUnitPrice({ addons: [] }, service, null, 's', order)).toBe(15000);
    expect(resolveItemUnitPrice({}, service, null, 's', order)).toBe(16000);
  });

  it('muzlatilgan narx tegilmaydi', () => {
    expect(resolveItemUnitPrice({ unitPrice: '14000.00', addons: [] }, service, null, 's', order)).toBe(14000);
  });
});
