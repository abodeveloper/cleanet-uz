import {
  PayoutRhythm,
  SELECTABLE_PAYOUT_RHYTHMS,
} from '../enums';
import {
  clampDayOfMonth,
  DEFAULT_PAYOUT_SCHEDULE,
  isoWeekdayOfKey,
  isPayoutDue,
  lastPayoutDay,
  normalizePayoutSchedule,
  payoutComponents,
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

    it('«oyda ikki marta» yo‘q — eski qiymat oyda bir marta deb o‘qiladi', () => {
      expect(isPayoutDue(PayoutRhythm.SEMI_MONTHLY, '2026-09-15')).toBe(false);
      expect(isPayoutDue(PayoutRhythm.SEMI_MONTHLY, '2026-09-05')).toBe(true);
      expect(
        resolvePayoutRhythm({
          wageType: 'none',
          workRhythm: PayoutRhythm.SEMI_MONTHLY,
        }),
      ).toBe(PayoutRhythm.MONTHLY);
      expect(SELECTABLE_PAYOUT_RHYTHMS).not.toContain(
        PayoutRhythm.SEMI_MONTHLY,
      );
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
    const base = { workRhythm: PayoutRhythm.WEEKLY };

    it('jadval HAMMAGA bitta — kunlik stavka ham korxona jadvalida', () => {
      // Foydalanuvchi: «pul haftalik bo'lsa hammaga birdek, oylik bo'lsa
      // oylik». Eski oklad (migratsiya qilinmagan reja) — oyda bir marta.
      for (const wageType of ['daily', 'daily_fixed', 'none']) {
        expect(resolvePayoutRhythm({ ...base, wageType })).toBe(
          PayoutRhythm.WEEKLY,
        );
      }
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
          wageType: 'none',
          workRhythm: null,
        }),
      ).toBe(PayoutRhythm.WEEKLY);
    });

    it('xodimga alohida ritm YO‘Q — oylikchiga «har kuni» qo‘yib bo‘lmaydi', () => {
      // Qo'lda tanlov olib tashlandi: DTO da ham, servisda ham, oynada ham.
      const read = (p: string) =>
        require('fs').readFileSync(
          require('path').join(__dirname, '../..', p),
          'utf8',
        ) as string;
      expect(read('modules/payroll/dto/payroll.dto.ts')).not.toMatch(
        /\bpayoutRhythm\?:/,
      );
      expect(read('modules/payroll/payroll.service.ts')).not.toMatch(
        /planRhythm|plan\??\.payoutRhythm/,
      );
    });
  });

  describe('payoutComponents — jadval PULNING TURIGA qarab', () => {
    const w = PayoutRhythm.WEEKLY;
    it('oylik + ish: oklad oyda bir, ish haqi korxona jadvalida', () => {
      expect(
        payoutComponents({
          wageType: 'monthly',
          workRatesEnabled: true,
          workRhythm: w,
        }),
      ).toEqual([
        { kind: 'base', rhythm: PayoutRhythm.MONTHLY, wage: 'monthly' },
        { kind: 'work', rhythm: PayoutRhythm.WEEKLY },
      ]);
    });
    it('kunlik + ish: kunlik ham ish haqi kuni — bitta to‘lov kuni', () => {
      expect(
        payoutComponents({
          wageType: 'daily',
          workRatesEnabled: true,
          workRhythm: w,
        }),
      ).toEqual([
        { kind: 'base', rhythm: PayoutRhythm.WEEKLY, wage: 'daily' },
        { kind: 'work', rhythm: PayoutRhythm.WEEKLY },
      ]);
      // Korxona oyda bir marta tanlasa — kunlik ham oyda bir marta
      // (korxona tanlovi, istisno yo'q).
      expect(
        payoutComponents({
          wageType: 'daily',
          workRatesEnabled: true,
          workRhythm: PayoutRhythm.MONTHLY,
        })[0].rhythm,
      ).toBe(PayoutRhythm.MONTHLY);
    });
    it('faqat kunlik stavka (ish haqi yo‘q) — ham korxona jadvalida', () => {
      for (const wageType of ['daily', 'daily_fixed']) {
        expect(
          payoutComponents({ wageType, workRatesEnabled: false, workRhythm: w }),
        ).toEqual([{ kind: 'base', rhythm: PayoutRhythm.WEEKLY, wage: 'daily' }]);
      }
    });
    it('faqat ish / faqat asosiy maosh — bitta qism', () => {
      expect(
        payoutComponents({
          wageType: 'none',
          workRatesEnabled: true,
          workRhythm: w,
        }),
      ).toEqual([{ kind: 'work', rhythm: PayoutRhythm.WEEKLY }]);
      expect(
        payoutComponents({
          wageType: 'monthly',
          workRatesEnabled: false,
          workRhythm: w,
        }),
      ).toEqual([
        { kind: 'base', rhythm: PayoutRhythm.MONTHLY, wage: 'monthly' },
      ]);
    });
    it('korxona ish haqini oylik bilan birga bera oladi', () => {
      expect(
        payoutComponents({
          wageType: 'monthly',
          workRatesEnabled: true,
          workRhythm: PayoutRhythm.MONTHLY,
        }).map((c) => c.rhythm),
      ).toEqual([PayoutRhythm.MONTHLY, PayoutRhythm.MONTHLY]);
    });
    it('oxirgi to‘lov kuni — bugun ham kiradi, kunlikda yo‘q', () => {
      const s = { weekday: 1, dayOfMonth: 5 };
      // 2026-09-28 — dushanba.
      expect(lastPayoutDay(PayoutRhythm.WEEKLY, '2026-09-28', s)).toBe(
        '2026-09-28',
      );
      expect(lastPayoutDay(PayoutRhythm.WEEKLY, '2026-09-30', s)).toBe(
        '2026-09-28',
      );
      expect(lastPayoutDay(PayoutRhythm.MONTHLY, '2026-09-26', s)).toBe(
        '2026-09-05',
      );
      expect(lastPayoutDay(PayoutRhythm.DAILY, '2026-09-26', s)).toBeNull();
    });
  });

  describe('jadvalni tozalash', () => {
    it('buzuq hafta kuni — dushanbaga', () => {
      expect(
        normalizePayoutSchedule({ weekday: 0, dayOfMonth: 5 }).weekday,
      ).toBe(1);
      expect(
        normalizePayoutSchedule({ weekday: 9, dayOfMonth: 5 }).weekday,
      ).toBe(1);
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
