import { OrderFulfillmentMode, OrderType } from '../enums';
import { catalogUnitPrice } from './order-pricing.util';
import {
  freezeOrderAddons,
  localizedAddonName,
  sanitizeServiceAddons,
} from './service-addons.util';

describe('Qo‘shimcha xizmatlar', () => {
  it('rahbar ro‘yxati tozalanadi, yangi qatorga id beriladi', () => {
    const rows = sanitizeServiceAddons([
      { name: '  Solib   berish ', price: '2000', leg: 'delivery' },
      { name: '', price: 1, leg: 'pickup' },
      { name: 'Manfiy', price: -1, leg: 'pickup' },
      { name: 'Bosqichsiz', price: 1, leg: 'wash' },
    ]);
    expect(rows).toEqual([
      { id: expect.stringMatching(/^[0-9a-f-]{36}$/), name: 'Solib berish', price: 2000, leg: 'delivery' },
    ]);
    expect(sanitizeServiceAddons(rows)).toEqual(rows);
    expect(sanitizeServiceAddons('x')).toEqual([]);
  });

  it('narx faqat sexda va o‘z xizmatiga qo‘shiladi', () => {
    const service = { id: 's', pricePerUnit: '16000', onSitePricePerUnit: '25000', expressPricePerUnit: '20000' };
    const { addons } = freezeOrderAddons(
      [{ serviceId: 's', addonId: 'a' }],
      [{ id: 's', addons: [{ id: 'a', name: 'Solib berish', price: 2000, leg: 'delivery' }] }],
    );
    const at = (id: string, fulfillmentMode: OrderFulfillmentMode, orderType: OrderType | null) =>
      catalogUnitPrice({ ...service, id }, { fulfillmentMode, orderType, serviceAddons: addons });
    expect(at('s', OrderFulfillmentMode.WORKSHOP, OrderType.STANDARD)).toBe(18000);
    expect(at('s', OrderFulfillmentMode.WORKSHOP, OrderType.EXPRESS)).toBe(22000);
    expect(at('s', OrderFulfillmentMode.ON_SITE, null)).toBe(25000);
    expect(at('x', OrderFulfillmentMode.WORKSHOP, OrderType.STANDARD)).toBe(16000);
  });

  it('tayyor nomlar tarjima qilinadi, boshqasi o‘zbekcha qoladi', () => {
    expect(localizedAddonName("Yig'ib olish", 'ru')).toBe('Соберём сами');
    expect(localizedAddonName('Solib berish', 'uz')).toBe('Solib berish');
    expect(localizedAddonName('Lift yo‘q', 'ru')).toBe('Lift yo‘q');
  });
});
