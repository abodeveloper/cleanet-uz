import { describe, expect, it } from 'vitest';
import { groupServiceRates } from './service-rate-groups';
import type { CompensationServiceRate } from './types';

const rate = (serviceId: string, kind: string, variantName: string | null, value: number, washLineId: string | null) =>
  ({ serviceId, serviceName: `${kind} yuvish`, unitType: 'sq_meter', kindKey: kind.toLowerCase(), kindName: kind, variantName, washLineId, rate: value }) as CompensationServiceRate;
const lines = [
  { id: 'nozik', name: 'Nozik', own: false },
  { id: 'rotor', name: 'Rotor', own: true },
];
const rates = [
  rate('1', 'Adyol', 'Qalin', 100, 'nozik'),
  rate('2', 'Gilam', 'Oddiy', 300, 'rotor'),
  rate('3', 'Gilam', 'Jun', 300, 'rotor'),
  rate('4', 'Gilam', 'Ipak', 900, 'rotor'),
  rate('5', 'Matras', 'Katta', 50, 'rotor'),
  rate('6', 'Matras', 'Kichik', 50, 'rotor'),
];

describe('tarif ro‘yxati', () => {
  it('xodimning bo‘limi birinchi, boshqasi ham qoladi', () => {
    const groups = groupServiceRates(rates, lines);
    expect(groups.map((g) => [g.name, g.own, g.count])).toEqual([['Rotor', true, 5], ['Nozik', false, 1]]);
  });

  it('bir xil tarifli turlar bitta qatorda, farqlisi alohida', () => {
    const [rotor] = groupServiceRates(rates, lines);
    expect(rotor!.kinds.map((k) => [k.title, k.allSame, k.rows.map((r) => [r.variants, r.rate])])).toEqual([
      ['Gilam', false, [[['Oddiy', 'Jun'], 300], [['Ipak'], 900]]],
      ['Matras', true, [[['Katta', 'Kichik'], 50]]],
    ]);
  });

  it('bo‘lim yo‘q korxona yoki o‘chirilgan bo‘lim — bitta ochiq ro‘yxat', () => {
    expect(groupServiceRates(rates)).toMatchObject([{ id: 'none', own: true, count: 6 }]);
    expect(groupServiceRates([rate('9', 'Gilam', null, 1, 'gone')], lines)).toMatchObject([{ id: 'none', count: 1 }]);
  });
});
