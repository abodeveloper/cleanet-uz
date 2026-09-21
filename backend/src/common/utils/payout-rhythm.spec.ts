import { PayoutRhythm } from '../enums';
import {
  clampDayOfMonth,
  DEFAULT_PAYOUT_SCHEDULE,
  isoWeekdayOfKey,
  isPayoutDue,
  normalizePayoutSchedule,
  resolvePayoutRhythm,
} from './payout-rhythm.util';

describe("to'lov ritmi", () => {
  describe('isPayoutDue', () => {
    it('kunlik — har kuni', () => {
      for (const key of ['2026-09-01', '2026-09-20', '2026-02-29']) {
        expect(isPayoutDue(PayoutRhythm.DAILY, key)).toBe(true);
      }
    });

    it('haftalik — faqat tanlangan kunda', () => {
      // 2026-09-21 — dushanba.
      expect(isoWeekdayOfKey('2026-09-21')).toBe(1);
      expect(
        isPayoutDue(PayoutRhythm.WEEKLY, '2026-09-21', {
          weekday: 1,
          dayOfMonth: 5,
        }),
      ).toBe(true);
      expect(
        isPayoutDue(PayoutRhythm.WEEKLY, '2026-09-22', {
          weekday: 1,
          dayOfMonth: 5,
        }),
      ).toBe(false);
    });

    it('oyda ikki marta — 15-kun va oyning OXIRGI kuni', () => {
      expect(isPayoutDue(PayoutRhythm.SEMI_MONTHLY, '2026-09-15')).toBe(true);
      expect(isPayoutDue(PayoutRhythm.SEMI_MONTHLY, '2026-09-30')).toBe(true);
      expect(isPayoutDue(PayoutRhythm.SEMI_MONTHLY, '2026-09-29')).toBe(false);
    });

    it('qisqa oyda yakuniy to‘lov kuni YO‘QOLMAYDI', () => {
      // Qattiq 30/31 yozilsa fevralda ikkinchi to'lov hech qachon kelmasdi.
      expect(isPayoutDue(PayoutRhythm.SEMI_MONTHLY, '2026-02-28')).toBe(true);
      expect(isPayoutDue(PayoutRhythm.SEMI_MONTHLY, '2024-02-29')).toBe(true);
      expect(isPayoutDue(PayoutRhythm.SEMI_MONTHLY, '2024-02-28')).toBe(false);
    });

    it('oylik — tanlangan kunda', () => {
      const s = { weekday: 1, dayOfMonth: 5 };
      expect(isPayoutDue(PayoutRhythm.MONTHLY, '2026-09-05', s)).toBe(true);
      expect(isPayoutDue(PayoutRhythm.MONTHLY, '2026-09-06', s)).toBe(false);
    });

    it('oylik 31-kun qisqa oyda oxirgi kunga QISILADI', () => {
      const s = { weekday: 1, dayOfMonth: 31 };
      expect(isPayoutDue(PayoutRhythm.MONTHLY, '2026-09-30', s)).toBe(true);
      expect(isPayoutDue(PayoutRhythm.MONTHLY, '2026-02-28', s)).toBe(true);
      expect(isPayoutDue(PayoutRhythm.MONTHLY, '2026-10-31', s)).toBe(true);
      expect(isPayoutDue(PayoutRhythm.MONTHLY, '2026-10-30', s)).toBe(false);
    });

    it('buzuq sana — false (hech kim ro‘yxatga tushmasin)', () => {
      expect(isPayoutDue(PayoutRhythm.DAILY, '')).toBe(false);
      expect(isPayoutDue(PayoutRhythm.DAILY, '2026-13-01')).toBe(false);
      expect(isPayoutDue(PayoutRhythm.MONTHLY, 'bugun')).toBe(false);
    });
  });

  describe('resolvePayoutRhythm — maosh turiga qarab', () => {
    const base = { planRhythm: null, workOnlyRhythm: PayoutRhythm.WEEKLY };

    it('kunlik — har kuni, oylik — oyda bir marta', () => {
      expect(resolvePayoutRhythm({ ...base, wageType: 'daily' })).toBe(
        PayoutRhythm.DAILY,
      );
      expect(resolvePayoutRhythm({ ...base, wageType: 'monthly' })).toBe(
        PayoutRhythm.MONTHLY,
      );
    });

    it('«faqat ish» — KORXONA sozlamasidan', () => {
      expect(resolvePayoutRhythm({ ...base, wageType: 'none' })).toBe(
        PayoutRhythm.WEEKLY,
      );
      expect(
        resolvePayoutRhythm({
          planRhythm: null,
          wageType: 'none',
          workOnlyRhythm: null,
        }),
      ).toBe(PayoutRhythm.MONTHLY);
    });

    it('qo‘lda tanlangan istisno maosh turidan USTUN', () => {
      // Kunlik ishlab pulini oyda bir yig'ib oladigan xodim.
      expect(
        resolvePayoutRhythm({
          ...base,
          planRhythm: PayoutRhythm.MONTHLY,
          wageType: 'daily',
        }),
      ).toBe(PayoutRhythm.MONTHLY);
    });

    it('eski «so‘raganda» — maosh turiga qarab o‘qiladi', () => {
      expect(
        resolvePayoutRhythm({
          ...base,
          planRhythm: PayoutRhythm.ON_DEMAND,
          wageType: 'daily',
        }),
      ).toBe(PayoutRhythm.DAILY);
    });
  });

  describe('jadvalni tozalash', () => {
    it('buzuq hafta kuni — dushanbaga', () => {
      expect(normalizePayoutSchedule({ weekday: 0, dayOfMonth: 5 }).weekday)
        .toBe(1);
      expect(normalizePayoutSchedule({ weekday: 9, dayOfMonth: 5 }).weekday)
        .toBe(1);
    });

    it('oy kuni 1–31 oralig‘ida qisiladi', () => {
      expect(normalizePayoutSchedule({ dayOfMonth: 0 }).dayOfMonth).toBe(1);
      expect(normalizePayoutSchedule({ dayOfMonth: 99 }).dayOfMonth).toBe(31);
    });

    it('bo‘sh sozlama — default', () => {
      expect(normalizePayoutSchedule(null)).toEqual(DEFAULT_PAYOUT_SCHEDULE);
    });
  });

  describe('clampDayOfMonth', () => {
    it('oy uzunligiga qisiladi', () => {
      expect(clampDayOfMonth(31, '2026-02-10')).toBe(28);
      expect(clampDayOfMonth(31, '2024-02-10')).toBe(29);
      expect(clampDayOfMonth(15, '2026-09-10')).toBe(15);
    });
  });
});
