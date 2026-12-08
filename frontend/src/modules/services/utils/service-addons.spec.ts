import { describe, expect, it } from 'vitest';
import { catalogUnitPrice } from './fulfillment-scope';
import { addonGroups, addonPresets, picksFromRequest } from './service-addons';

const lay = { id: 'lay', name: 'Solib berish', price: 2000, leg: 'delivery' as const };
const carpet = { id: 'c', name: 'Gilam yuvish', unitType: 'sq_meter' as const, addons: [lay] };
const frozen = [{ serviceId: 'c', addonId: 'lay', name: 'Solib berish', price: '1500.00', leg: 'delivery' as const }];

describe('Qo‘shimcha xizmatlar', () => {
  it('tayyor ishlar buyumga xos: gilam solinadi, parda ilinadi', () => {
    const names = (k: string) => addonPresets(k).map((p) => p.name);
    expect(names('carpet')).toEqual(['Yig‘ib olish', 'Chang qoqish', 'Solib berish']);
    expect(names('curtain')).toEqual(['Yig‘ib olish', 'Dazmol', 'Ilish']);
    expect(names('pillow')).toEqual([]);
  });

  it('qo‘shimchasi yo‘q va faqat joyidagi xizmat chiqmaydi', () => {
    expect(addonGroups([carpet, { ...carpet, id: 'x', addons: [] }, { ...carpet, id: 'y', fulfillmentScope: 'on_site' }]).map((g) => g.serviceId)).toEqual(['c']);
  });

  it('buyurtmada muzlatilgan narx ustun, katalogdan o‘chgani ham ko‘rinadi', () => {
    expect(addonGroups([carpet], frozen)[0].options).toEqual([{ addonId: 'lay', name: 'Solib berish', price: 1500, leg: 'delivery' }]);
    expect(addonGroups([{ ...carpet, addons: [] }], frozen)).toHaveLength(1);
  });

  it('so‘rovdan — faqat katalogda bori', () => {
    expect(picksFromRequest([{ id: 'c', addons: [{ id: 'lay' }, { id: 'eski' }] }, { id: 'k' }], [carpet])).toEqual([
      { serviceId: 'c', addonId: 'lay' },
    ]);
  });

  it('katalog narxi server bilan bir: sexda qo‘shiladi, joyida yo‘q', () => {
    const s = { id: 'c', pricePerUnit: '16000.00', expressPricePerUnit: '20000.00' };
    expect(Number(catalogUnitPrice(s, { fulfillmentMode: 'workshop', serviceAddons: frozen }))).toBe(17500);
    expect(Number(catalogUnitPrice(s, { fulfillmentMode: 'workshop', orderType: 'express', serviceAddons: frozen }))).toBe(21500);
    expect(Number(catalogUnitPrice(s, { fulfillmentMode: 'on_site', serviceAddons: frozen }))).toBe(16000);
  });
});
