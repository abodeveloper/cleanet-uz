import {
  normalizeBonusProgram,
  DEFAULT_BONUS_PROGRAM,
} from '../../common/settings/bonus-program';
import {
  bonusBalance,
  bonusExpiresAt,
  redeemableBonus,
  takeFromLots,
} from './bonus-rules';

const now = new Date('2026-12-03T07:00:00Z');
const lot = (id: string, remaining: number, expiresAt: string) => ({
  id,
  remaining,
  expiresAt: new Date(expiresAt),
});

describe('bonus rules', () => {
  it('sozlama: bo‘sh qiymat — o‘chiq va standart; chegaradan tashqarisi qisiladi', () => {
    expect(normalizeBonusProgram(null)).toEqual(DEFAULT_BONUS_PROGRAM);
    const p = normalizeBonusProgram({
      enabled: true,
      cashbackPercent: 99,
      maxPayPercent: 0,
      validMonths: '6',
      kabinetGift: -5,
    });
    expect(p).toMatchObject({
      enabled: true,
      cashbackPercent: 20,
      maxPayPercent: 1,
      validMonths: 6,
      kabinetGift: 0,
    });
  });

  it('muddat: 31-yanvar + 1 oy = fevral oxiri', () => {
    expect(
      bonusExpiresAt(new Date('2026-01-31T10:00:00Z'), 1).toISOString(),
    ).toBe('2026-02-28T10:00:00.000Z');
    expect(
      bonusExpiresAt(new Date('2026-12-03T10:00:00Z'), 12).toISOString(),
    ).toBe('2027-12-03T10:00:00.000Z');
  });

  it('balans: muddati o‘tgani sanalmaydi; eng yaqin yonadigani — o‘sha kun yig‘indisi', () => {
    const b = bonusBalance(
      [
        lot('a', 20_000, '2027-06-01T05:00:00Z'),
        lot('b', 4_000, '2027-01-15T04:00:00Z'),
        lot('c', 6_000, '2027-01-15T15:00:00Z'),
        lot('d', 9_000, '2026-12-01T00:00:00Z'),
        lot('e', 0, '2026-12-20T00:00:00Z'),
      ],
      now,
    );
    expect(b.available).toBe(30_000);
    expect(b.nextExpiry).toEqual({
      amount: 10_000,
      at: '2027-01-15T04:00:00.000Z',
    });
    expect(bonusBalance([], now)).toEqual({ available: 0, nextExpiry: null });
  });

  it('sarf: avval tez yonadiganidan; muddati o‘tganidan olinmaydi', () => {
    expect(
      takeFromLots(
        [
          lot('late', 20_000, '2027-06-01T00:00:00Z'),
          lot('soon', 10_000, '2027-01-15T00:00:00Z'),
          lot('dead', 50_000, '2026-11-01T00:00:00Z'),
        ],
        25_000,
        now,
      ),
    ).toEqual([
      { lotId: 'soon', amount: 10_000 },
      { lotId: 'late', amount: 15_000 },
    ]);
  });

  it('ishlatiladigan bonus: bori, foiz chegarasi va to‘lanmagan qismdan kichigi', () => {
    // Chizmadagi misol: 96 000 aksiyadan keyin, 30% = 28 800.
    expect(
      redeemableBonus({
        available: 30_000,
        total: 96_000,
        paid: 0,
        maxPayPercent: 30,
      }),
    ).toBe(28_800);
    expect(
      redeemableBonus({
        available: 5_000,
        total: 96_000,
        paid: 0,
        maxPayPercent: 30,
      }),
    ).toBe(5_000);
    // Avans 80 000 olingan — qolgani 16 000, bonus undan oshmaydi.
    expect(
      redeemableBonus({
        available: 30_000,
        total: 96_000,
        paid: 80_000,
        maxPayPercent: 30,
      }),
    ).toBe(16_000);
    // To'liq to'langan — bonus yo'q (qaytim chiqmasin).
    expect(
      redeemableBonus({
        available: 30_000,
        total: 96_000,
        paid: 96_000,
        maxPayPercent: 30,
      }),
    ).toBe(0);
    // Tiyin bonus bo'lmaydi.
    expect(
      redeemableBonus({
        available: 30_000,
        total: 33_333,
        paid: 0,
        maxPayPercent: 30,
      }),
    ).toBe(9_999);
  });
});
