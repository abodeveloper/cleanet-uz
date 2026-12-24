import { giftExpiresAt, giftHeadline, giftInputError } from './gift-rules';

const ctx = { maxPercent: 30, bonusEnabled: true };

describe('mijozga sovg‘a qoidalari', () => {
  it('foiz — bonus dasturi chegarasigacha, butun son', () => {
    const d = (v: number) =>
      giftInputError(
        {
          kind: 'discount',
          rewardType: 'percent',
          rewardValue: v,
          term: { days: 30 },
        },
        ctx,
      );
    expect(d(30)).toBeNull();
    expect(d(31)).toMatch('30%');
    expect(d(12.5)).toMatch('30%');
    expect(d(0)).toBe('Chegirmani kiriting');
  });

  it('summa va muddat chegaralari; bonus dastur o‘chiq bo‘lsa yo‘q', () => {
    expect(
      giftInputError(
        {
          kind: 'discount',
          rewardType: 'amount',
          rewardValue: 999,
          term: { days: 30 },
        },
        ctx,
      ),
    ).toMatch('so‘m');
    expect(
      giftInputError(
        {
          kind: 'discount',
          rewardType: 'amount',
          rewardValue: 20_000,
          term: { days: 3 },
        },
        ctx,
      ),
    ).toMatch('kun');
    expect(
      giftInputError(
        { kind: 'bonus', amount: 10_000 },
        { ...ctx, bonusEnabled: false },
      ),
    ).toMatch('o‘chiq');
    expect(giftInputError({ kind: 'bonus', amount: 10_000 }, ctx)).toBeNull();
  });

  it('muddat — Toshkent kunining oxirigacha', () => {
    // 3-dekabr 12:00 Toshkent + 30 kun → 2-yanvar 23:59:59 Toshkent.
    expect(
      giftExpiresAt(new Date('2026-12-03T07:00:00Z'), {
        days: 30,
      })?.toISOString(),
    ).toBe('2027-01-02T18:59:59.000Z');
    // Kalendar oyi; 31-avgust + 6 oy — fevralning oxirgi kuni.
    expect(
      giftExpiresAt(new Date('2026-12-24T07:00:00Z'), {
        months: 6,
      })?.toISOString(),
    ).toBe('2027-06-24T18:59:59.000Z');
    expect(
      giftExpiresAt(new Date('2026-08-31T07:00:00Z'), {
        months: 6,
      })?.toISOString(),
    ).toBe('2027-02-28T18:59:59.000Z');
    expect(giftExpiresAt(new Date(), null)).toBeNull();
  });

  it('mijozga sabab aytilmaydi — faqat ohang', () => {
    expect(giftHeadline('late', 'uz')).toBe('Noqulaylik uchun uzr so‘raymiz');
    expect(giftHeadline('damaged', 'ru')).toBe(
      'Приносим извинения за неудобство',
    );
    expect(giftHeadline('loyal', 'uz')).toMatch('rahmat');
  });
});
