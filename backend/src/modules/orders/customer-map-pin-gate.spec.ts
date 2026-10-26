import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Mijoz eshigidagi amallar pinni MAJBURIY tekshiradi — UI o‘chirilsa ham
 * API aylanib o‘tmasin.
 */
describe('mijoz pin to‘sig‘i (manba)', () => {
  const root = join(__dirname);

  it('mashinaga olish va yetkazish assertCustomerMapPin chaqiradi', () => {
    const intake = readFileSync(
      join(root, 'order-intake.service.ts'),
      'utf8',
    );
    const delivery = readFileSync(
      join(root, 'order-delivery.service.ts'),
      'utf8',
    );
    const inVan = intake.indexOf('async confirmPickupInVan(');
    const complete = delivery.indexOf('async completeDelivery(');
    expect(inVan).toBeGreaterThan(-1);
    expect(complete).toBeGreaterThan(-1);
    expect(
      intake.slice(inVan, inVan + 800),
    ).toContain('assertCustomerMapPin');
    expect(
      delivery.slice(complete, complete + 800),
    ).toContain('assertCustomerMapPin');
  });
});
