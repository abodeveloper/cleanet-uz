import { describe, expect, it } from 'vitest';
import type { CustomerAppCatalogService } from '@/modules/customer-app';
import { groupPrice, groupServices, groupSizes, groupSummary, joinVariants, spreadServices, variantLabel } from './service-groups';

const s = (id: string, p: Partial<CustomerAppCatalogService>) =>
  ({ id, name: id, price: null, rate: null, unit: 'piece', ...p }) as CustomerAppCatalogService;
const single = s('k1', { name: 'Ko‘rpa (1 kishilik)', itemName: 'Ko‘rpa', groupKey: 'korpa', variant: '1 kishilik', price: '70 000 so‘m', rate: 70000 });
const thick = s('k2', { name: 'Ko‘rpa (qalin)', itemName: 'Ko‘rpa', groupKey: 'korpa', variant: 'qalin', price: '80 000 so‘m', rate: 80000 });
const carpet = s('c', { name: 'Gilam', itemName: 'Gilam', groupKey: 'gilam', serviceName: 'Gilam yuvish', price: '11 000 so‘m/m²', rate: 11000, unit: 'sq_meter' });

describe('Buyum turlari bitta kartada', () => {
  it('bir buyumning turlari yig‘iladi, yolg‘izi to‘liq nomi bilan qoladi', () => {
    expect(groupServices([single, carpet, thick]).map((g) => [g.name, g.services.length])).toEqual([
      ['Ko‘rpa', 2],
      ['Gilam', 1],
    ]);
    expect(groupServices([single])[0].name).toBe('Ko‘rpa (1 kishilik)');
  });

  it('eski serverda (kalit yo‘q) bir nomli xizmatlar ham alohida', () => {
    expect(groupServices([s('a', { name: 'Gilam' }), s('b', { name: 'Gilam' })])).toHaveLength(2);
  });

  it('turi yo‘q bo‘lsa xizmat nomi farqlaydi', () => {
    expect(variantLabel(single)).toBe('1 kishilik');
    expect(variantLabel(carpet)).toBe('Gilam yuvish');
  });

  it('narx — eng pasti; birlik har xil bo‘lsa yo‘q', () => {
    expect(groupPrice(groupServices([thick, single])[0])).toEqual({ price: '70 000 so‘m', from: true });
    expect(groupPrice(groupServices([single])[0])).toEqual({ price: '70 000 so‘m', from: false });
    expect(groupPrice(groupServices([single, { ...thick, unit: 'kg' }])[0])).toBeNull();
    expect(groupPrice(groupServices([{ ...single, price: null, rate: null }])[0])).toBeNull();
  });

  it('hisoblagichda turlar boshqa buyumni siqib chiqarmaydi', () => {
    expect(spreadServices([single, thick, carpet], 2).map((x) => x.id)).toEqual(['k1', 'c']);
    expect(spreadServices([single, thick, carpet], 6)).toHaveLength(3);
  });

  it('o‘lcham so‘raladi: hamma turida ikkalasi ham bo‘lsa; aks holda bitta ro‘yxat', () => {
    const v = (id: string, size: string, type: string) => s(id, { groupKey: 'adyol', itemName: 'Adyol', variant: `${size}, ${type}`, sizeName: size, typeName: type });
    const [g] = groupServices([v('a', '1', 'Yupqa'), v('b', '1', 'Qalin'), v('c', '2', 'Yupqa')]);
    expect([groupSizes(g), groupSummary(g)]).toEqual([['1', '2'], '1, 2']);
    expect(groupSizes({ ...g, services: g.services.slice(0, 2) })).toEqual([]);
    expect(groupSizes({ ...g, services: [...g.services, s('d', { variant: 'Par' })] })).toEqual([]);
  });

  it('turida vergul bo‘lsa nuqtali vergul bilan ajraladi', () => {
    expect(joinVariants(['Oddiy', 'Qalin tukli'])).toBe('Oddiy, Qalin tukli');
    expect(joinVariants(['1 kishilik, qalin', '2 kishilik, par'])).toBe('1 kishilik, qalin; 2 kishilik, par');
  });
});
