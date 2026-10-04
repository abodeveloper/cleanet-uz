import { PayoutRhythm } from '../enums';
import {
  payoutPeriodEndDay,
  previousPayoutDay,
} from './payout-rhythm.util';

/**
 * «Bugun to'lanadi» ro'yxati ilgari FAQAT bugunni bilardi.
 *
 * - Kassir 5-oktabrda to'lay olmay qolsa, 6-oktabrda ro'yxat BO'SH
 *   bo'lar va to'lanmagan oylik hech qayerda ko'rinmasdi.
 * - Ro'yxatdagi summa esa bitta raqam edi, holbuki u ikki narsadan
 *   iborat: to'lanayotgan davr va o'shandan keyin to'planib ulgurgani.
 */
describe('to‘lov kuni — kechikish va davr chegarasi', () => {
  const schedule = { weekday: 1, dayOfMonth: 5 };

  it('oylikda oldingi to‘lov kuni — shu yoki o‘tgan oyning 5-sanasi', () => {
    expect(
      previousPayoutDay(PayoutRhythm.MONTHLY, '2026-10-20', schedule),
    ).toBe('2026-10-05');
    // To'lov kunining O'ZIDA — oldingisi o'tgan oyda (bugun kirmaydi).
    expect(
      previousPayoutDay(PayoutRhythm.MONTHLY, '2026-10-05', schedule),
    ).toBe('2026-09-05');
  });

  it('haftalikda — oldingi dushanba', () => {
    // 2026-10-07 — chorshanba.
    expect(previousPayoutDay(PayoutRhythm.WEEKLY, '2026-10-07', schedule)).toBe(
      '2026-10-05',
    );
  });

  it('KUNLIKDA kechikish tushunchasi YO‘Q', () => {
    // Har kun to'lov kuni: «o'tkazib yuborildi» degan holat bo'lmaydi.
    expect(previousPayoutDay(PayoutRhythm.DAILY, '2026-10-07', schedule)).toBe(
      null,
    );
    expect(payoutPeriodEndDay(PayoutRhythm.DAILY, '2026-10-07')).toBe(null);
  });

  it('oylik to‘lov O‘TGAN OY uchun', () => {
    expect(payoutPeriodEndDay(PayoutRhythm.MONTHLY, '2026-10-05')).toBe(
      '2026-09-30',
    );
    // Qisqa oy ham to'g'ri: mart to'lovi fevral oxirigacha.
    expect(payoutPeriodEndDay(PayoutRhythm.MONTHLY, '2026-03-05')).toBe(
      '2026-02-28',
    );
  });

  it('haftalik to‘lov KECHAGACHA', () => {
    expect(payoutPeriodEndDay(PayoutRhythm.WEEKLY, '2026-10-05')).toBe(
      '2026-10-04',
    );
  });

  it('yil chegarasidan o‘tadi', () => {
    expect(
      previousPayoutDay(PayoutRhythm.MONTHLY, '2027-01-03', schedule),
    ).toBe('2026-12-05');
    expect(payoutPeriodEndDay(PayoutRhythm.MONTHLY, '2027-01-05')).toBe(
      '2026-12-31',
    );
  });

  it('bugun to‘lov kuni bo‘lsa ham OLDINGISI tekshiriladi; davr ishga kirgandan keyin', () => {
    // Ikki haftadir olmagan xodim aynan navbatdagi to'lov kunida oddiy
    // «bugun» qatori bo'lib ko'rinardi (`missedDay = due ? null : …`).
    // 1-avgustda kelgan oylikchi esa 5-avgustdagi (iyul uchun) to'lov
    // kunida «kechikkan» chiqardi — solishtirish DAVR oxiri bilan.
    const src = require('fs').readFileSync(
      require('path').join(__dirname, '../../modules/payroll/payroll.service.ts'),
      'utf8',
    ) as string;
    expect(src).not.toMatch(/const missedDay = due\s*\?/);
    expect(src).toMatch(/payoutPeriodEndDay\(rhythm, payday\)/);
  });
});
