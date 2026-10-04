import { readFileSync } from 'fs';
import { join } from 'path';
import { RewashPenaltyMode } from '../../entities/payroll-settings.entity';
import { WorkLogRole } from '../../common/enums';
import {
  distributeRewashEventAmount,
  isClientRewashReturn,
  isReturnChargeable,
  resolveRewashSplit,
  rewashMonthStart,
} from './rewash-penalty.rules';

/**
 * Qayta yuvish jarimasi — QAYTARISH PAYTIDA, bitta oqim.
 *
 * Ilgari u ish haqini yopishda ushlanardi, qolgan jarimalar esa hisobdan
 * darrov ayirilardi. Ikki oqim = ikki lug'at, ikki ro'yxat va kassir
 * uchun «qaysi biri qayerda?» degan doimiy savol. Endi hammasi
 * `payroll_adjustments` orqali yuradi.
 */
describe('qayta yuvish jarimasi — qaytarish paytida', () => {
  describe('qoida ORQAGA o‘zgarmaydi', () => {
    it('har qaytarish uchun — har doim jarimali', () => {
      expect(
        isReturnChargeable({
          mode: RewashPenaltyMode.PER_RETURN,
          freeQuota: 3,
          returnsBefore: 0,
          chargedBefore: 0,
        }),
      ).toBe(true);
    });

    it('bepul kvota — oyning birinchi N tasi bepul', () => {
      const ask = (returnsBefore: number) =>
        isReturnChargeable({
          mode: RewashPenaltyMode.FREE_QUOTA,
          freeQuota: 2,
          returnsBefore,
          chargedBefore: 0,
        });
      expect(ask(0)).toBe(false); // 1-chi
      expect(ask(1)).toBe(false); // 2-chi
      expect(ask(2)).toBe(true); // 3-chi
    });

    it('kamida N ta bo‘lsa — oyda BIR MARTA', () => {
      const ask = (returnsBefore: number, chargedBefore: number) =>
        isReturnChargeable({
          mode: RewashPenaltyMode.FLAT_IF_ANY,
          freeQuota: 2,
          returnsBefore,
          chargedBefore,
        });
      expect(ask(0, 0)).toBe(false); // hali bitta
      expect(ask(1, 0)).toBe(true); // ikkinchisi — yoziladi
      expect(ask(5, 1)).toBe(false); // allaqachon yozilgan
    });

    it('eskirgan foiz chegarasi — har qaytarish kabi o‘qiladi', () => {
      // Qiymat eski yozuvlarda uchraydi; u ORQAGA o'zgaradigan yagona
      // qoida edi, shuning uchun yangi hisobda ishlatilmaydi.
      expect(
        isReturnChargeable({
          mode: RewashPenaltyMode.RATE_THRESHOLD,
          freeQuota: 0,
          returnsBefore: 0,
          chargedBefore: 0,
        }),
      ).toBe(true);
    });
  });

  describe('taqsimot', () => {
    const logs = [
      { id: 'w1', role: WorkLogRole.WASHER, share: 1 },
      { id: 'p1', role: WorkLogRole.PACKAGER, share: 1 },
    ];

    it('mijozdan qaytgan — yuvuvchi ulushi sozlamadan', () => {
      const split = resolveRewashSplit(
        { rewashSplitClientWasherPercent: 60 },
        true,
      );
      const out = distributeRewashEventAmount(logs, 30000, split);
      expect(out.get('w1')).toBe(18000);
      expect(out.get('p1')).toBe(12000);
    });

    it('rol bo‘lmasa — jami ikkinchisiga o‘tadi, summa saqlanadi', () => {
      const split = { washerPct: 60, packagerPct: 40 };
      const out = distributeRewashEventAmount(
        [{ id: 'w1', role: WorkLogRole.WASHER, share: 1 }],
        30000,
        split,
      );
      expect(out.get('w1')).toBe(30000);
    });

    it('sexdan topilgan qaytarish mijozdan farqlanadi', () => {
      expect(isClientRewashReturn('washer')).toBe(false);
      expect(isClientRewashReturn('operator')).toBe(true);
      expect(isClientRewashReturn(null)).toBe(true);
    });
  });

  describe('sanoq oynasi — KALENDAR oyi, biznes mintaqasida', () => {
    it('oy boshi Toshkent 1-kun 00:00 (UTC’da oldingi kun 19:00)', () => {
      const start = rewashMonthStart(new Date('2026-09-19T08:40:00Z'));
      expect(start.toISOString()).toBe('2026-08-31T19:00:00.000Z');
    });

    it('1-sentabr 03:00 (Toshkent) — hali SENTABR', () => {
      // Jarayon UTC'da ishlaydi; chegara qo'lda hisoblansa bu payt
      // avgustga tushib, kvota noto'g'ri sanalardi.
      const early = new Date('2026-08-31T22:00:00Z'); // Toshkent 1-sen 03:00
      expect(rewashMonthStart(early).toISOString()).toBe(
        '2026-08-31T19:00:00.000Z',
      );
    });
  });

  describe('oqim bitta — ish haqi jarima ushlamaydi', () => {
    const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');
    const service = read('payroll.service.ts');
    const support = read('../orders/order-support.service.ts');
    const rewash = read('rewash-penalty.service.ts');

    it('qaytarish nuqtasi jarimani o‘zi yozadi', () => {
      const fn = support.slice(
        support.indexOf('async markWorkCompletionsReturned('),
      );
      expect(fn).toContain('this.rewashPenalty.chargeForItemReturn(');
    });

    it('jarima hisobga (payroll_adjustments) yoziladi', () => {
      expect(rewash).toContain('PayrollAdjustmentType.PENALTY');
      expect(rewash).toContain('StaffPenaltyType.REWASH');
      expect(rewash).toContain('penaltyAdjustmentId: adjustment.id');
    });

    it('ochiq davr uchun jarima HISOBLANMAYDI (faqat tarix)', () => {
      const start = service.indexOf('private async applyRewashPenalties(');
      expect(start).toBeGreaterThan(-1);
      const fn = service.slice(
        start,
        service.indexOf('private async applyClosedRewashPenalties('),
      );
      // Yopilmagan davrda darhol chiqib ketadi.
      expect(fn).toContain('if (!includePaid) return;');
      // Eski, payroll orqali kesilganlar tiklanadi.
      expect(fn).toContain('penaltyPayrollId: Not(IsNull())');
    });

    it('jarima xodim hisob tarixida — o‘z ish yozuvi bilan bog‘langan', () => {
      // Jarimalar ALOHIDA ro'yxatda emas (eski `getMyPenalties` jarimani
      // boshqa qoida bilan sanab, ko'chirma bilan zid chiqardi) — hisob
      // tarixidagi qator manbasini ish yozuvidan oladi.
      expect(service).not.toContain('async getMyPenalties(');
      expect(service).toContain('penaltyAdjustmentId: In(ids)');
    });
  });
});
