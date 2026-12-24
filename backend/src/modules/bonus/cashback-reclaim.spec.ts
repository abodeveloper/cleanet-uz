import { cashbackToReclaim } from './cashback-reclaim';

const lot = (id: string, kept: number, base: number, remaining = kept) => ({
  id,
  kept,
  base,
  remaining,
});

describe('cashbackToReclaim', () => {
  it('to‘langan summa kamaymagan — hech narsa olinmaydi', () => {
    expect(cashbackToReclaim([lot('a', 18_000, 600_000)], 600_000)).toEqual([]);
  });

  it('to‘liq va qisman qaytarish', () => {
    expect(cashbackToReclaim([lot('a', 18_000, 600_000)], 0)).toEqual([
      { id: 'a', amount: 18_000, base: 0 },
    ]);
    expect(cashbackToReclaim([lot('a', 18_000, 600_000)], 400_000)).toEqual([
      { id: 'a', amount: 6_000, base: 400_000 },
    ]);
  });

  it('yangi lotdan boshlanadi, yetmasa eskisidan', () => {
    const lots = [lot('yangi', 6_600, 220_000), lot('eski', 6_000, 200_000)];
    expect(cashbackToReclaim(lots, 200_000)).toEqual([
      { id: 'yangi', amount: 6_600, base: 0 },
    ]);
    expect(cashbackToReclaim(lots, 100_000)).toEqual([
      { id: 'yangi', amount: 6_600, base: 0 },
      { id: 'eski', amount: 3_000, base: 100_000 },
    ]);
  });

  it('ishlatilgani olinmaydi, uning asosi lotda qoladi', () => {
    expect(cashbackToReclaim([lot('a', 18_000, 600_000, 6_000)], 0)).toEqual([
      { id: 'a', amount: 6_000, base: 400_000 },
    ]);
    expect(cashbackToReclaim([lot('a', 18_000, 600_000, 0)], 0)).toEqual([]);
  });
});
