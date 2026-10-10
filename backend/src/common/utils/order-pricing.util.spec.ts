import * as fs from 'fs';
import * as path from 'path';
import { OrderFulfillmentMode, ServiceUnitType } from '../enums';
import {
  catalogUnitPrice,
  catalogUnitPriceField,
  computeItemLineTotal,
} from './order-pricing.util';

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
