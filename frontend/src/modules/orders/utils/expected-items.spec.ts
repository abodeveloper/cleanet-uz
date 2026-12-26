import { describe, expect, it } from 'vitest';
import type { OrderFormService } from '../types/order.types';
import { expectedFromRequest, expectedItemsText, expectedMissing, setExpectedCount } from './expected-items';

const s = (id: string, itemName: string, unitType: string, itemKind: string) =>
  ({ id, name: `${itemName} yuvish`, itemName, unitType, itemKind, pricePerUnit: '1' }) as OrderFormService;
const services = [
  s('oddiy', 'Gilam', 'sq_meter', 'carpet'),
  s('jun', 'Gilam', 'sq_meter', 'carpet'),
  s('tyul', 'Parda', 'kg', 'curtain'),
  s('par', 'Yostiq', 'piece', 'pillow'),
];

describe('mijoz aytgan taxminiy buyumlar', () => {
  it('soni qo‘yiladi, 0 — ro‘yxatdan chiqadi', () => {
    const one = setExpectedCount([], { name: 'Gilam', kind: 'carpet' }, 1);
    expect(setExpectedCount(one, { name: 'gilam' }, 3)).toEqual([{ name: 'Gilam', kind: 'carpet', count: 3 }]);
    expect(setExpectedCount(one, { name: 'Gilam' }, 0)).toEqual([]);
    expect(setExpectedCount(one, { name: 'Gilam' }, 500)[0]!.count).toBe(99);
  });

  it('kilogrammli xizmatda AI aytilgan donani beradi', () => {
    expect(
      expectedFromRequest([{ id: 'tyul', name: 'Parda', pieces: 2 }], services),
    ).toMatchObject([{ name: 'Parda', count: 2 }]);
  });

  it('Kabinet so‘rovi: turlari qo‘shiladi, kilogramm dona deb olinmaydi', () => {
    expect(
      expectedFromRequest(
        [
          { id: 'oddiy', name: 'x', count: 2, sizes: [{}] },
          { id: 'jun', name: 'x' },
          { id: 'tyul', name: 'x', count: 5 },
          { id: 'ochirilgan', name: 'Divan yuvish', itemName: 'Divan', count: 1 },
        ],
        services,
      ),
    ).toEqual([
      { name: 'Gilam', kind: 'carpet', count: 3 },
      { name: 'Parda', kind: 'curtain', count: 1 },
      { name: 'Divan', kind: null, count: 1 },
    ]);
  });

  it('kiritilmagani faqat NOM bo‘yicha aytiladi', () => {
    const said = [
      { name: 'Gilam', count: 3 },
      { name: 'Parda', count: 1 },
    ];
    expect(expectedMissing(said, [{ serviceId: 'jun' }], services)).toEqual(['Parda']);
    expect(expectedMissing(said, [{ serviceId: 'jun' }, { serviceId: 'tyul' }], services)).toEqual([]);
  });

  it('matn', () => {
    const t = (_: string, p?: Record<string, string | number>) => `${p!.count} ta ${p!.name}`;
    expect(expectedItemsText(t, [{ name: 'Gilam', count: 3 }, { name: 'Parda', count: 1 }])).toBe('3 ta gilam, 1 ta parda');
    expect(expectedItemsText(t, null)).toBe('');
  });
});
