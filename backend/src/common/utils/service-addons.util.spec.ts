import { OrderFulfillmentMode, OrderType } from '../enums';
import { catalogUnitPrice } from './order-pricing.util';
import {
  freezeOrderAddons,
  localizedAddonName,
  mentionsAddon,
  requestAddonFields,
  sanitizeServiceAddons,
  shownAddons,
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
      { id: expect.stringMatching(/^[0-9a-f-]{36}$/), name: 'Solib berish', price: 2000, leg: 'delivery', always: false, pay: 0 },
    ]);
    expect(sanitizeServiceAddons(rows)).toEqual(rows);
    expect(sanitizeServiceAddons('x')).toEqual([]);
  });

  it('«odatda»: o‘z narxi qoladi, buyurtmada belgisi bilan; buyumi yo‘q bo‘lsa mijozga chiqmaydi', () => {
    const iron = { name: 'Dazmol', price: 5000, leg: 'after_wash' };
    const [usual, always, plain] = sanitizeServiceAddons([
      { ...iron, usual: true },
      { ...iron, name: 'Ilish', usual: true, always: true },
      { ...iron, name: 'Yamash' },
    ]);
    expect(usual).toMatchObject({ price: 5000, always: false, usual: true });
    expect(always).not.toHaveProperty('usual');
    expect(plain).not.toHaveProperty('usual');
    // Haydovchi ishida yo'q.
    expect(sanitizeServiceAddons([{ ...iron, leg: 'delivery', usual: true }])[0]).not.toHaveProperty('usual');
    const { addons } = freezeOrderAddons(
      [usual, plain].map((a) => ({ serviceId: 's', addonId: a.id })),
      [{ id: 's', addons: [usual, plain] }],
    );
    expect(addons!.map((a) => a.usual)).toEqual([true, undefined]);
    expect(shownAddons(addons, [{ serviceId: 'x' }]).map((a) => a.name)).toEqual(['Yamash']);
    expect(shownAddons(addons, [{ serviceId: 's' }])).toHaveLength(2);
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

  it('mijoz tilga olgani: tayyor nomlar uch yozuvda, boshqasi — birinchi so‘z o‘zagi', () => {
    for (const t of ["o'zingiz yig‘ib oling", 'йиғиб олинг', 'соберёте сами?']) expect(mentionsAddon('Yig‘ib olish', t)).toBe(true);
    expect(mentionsAddon('Yig‘ib olish', 'olib keting')).toBe(false);
    expect(mentionsAddon('Mebelni surish', 'mebellarni surib berasizmi')).toBe(true);
    expect(mentionsAddon('Mebelni surish', 'gilam qancha')).toBe(false);
  });

  it('so‘rov qatori: faqat shu xizmatda bori, matni bilan', () => {
    const lay = { id: 'a', name: 'Solib berish', price: 2000, leg: 'delivery' as const };
    expect(requestAddonFields('s', [lay], [{ serviceId: 's', addonId: 'a' }])).toEqual({ addons: [lay], detail: 'Solib berish' });
    expect(requestAddonFields('x', [lay], [{ serviceId: 's', addonId: 'a' }])).toEqual({});
    expect(requestAddonFields('s', null, undefined)).toEqual({});
  });
});
