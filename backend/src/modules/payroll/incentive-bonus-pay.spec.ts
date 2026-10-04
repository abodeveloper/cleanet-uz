import { PayModel } from '../../entities/payroll-settings.entity';
import { PayrollAdjustmentType } from '../../entities/payroll-adjustment.entity';
import { ServiceUnitType, WorkLogRole } from '../../common/enums';
import { isSystemAdjustment } from './adjustment-removal';
import { PayrollService } from './payroll.service';

/**
 * Rag'bat — ALOHIDA mukofot (o'z kuniga), buyurtma ishiga qo'shilmaydi.
 * Ilgari u ish yozuvidagi `bonus_unit_rate` orqali tarifga qo'shilar va
 * buyurtma yopilguncha «Yakunlanishi kutilmoqda» da turardi — hisoblangan
 * kunida esa hech narsa ko'rinmasdi.
 */
describe('rag‘bat — ish haqidan alohida', () => {
  const payroll = Object.create(PayrollService.prototype) as unknown as {
    logMeasureAndEarn: (...a: unknown[]) => { earned: number };
  };
  const item = {
    area: '12',
    quantity: 1,
    service: { unitType: ServiceUnitType.SQ_METER },
  };
  const rates = { payModel: PayModel.PER_UNIT, percent: 0 };

  it('ish haqi — faqat tarif (eski `bonus_unit_rate` o‘qilmaydi)', () => {
    const r = payroll.logMeasureAndEarn(item, rates, WorkLogRole.WASHER, {
      unitRate: '1500',
      percent: null,
      bonusUnitRate: '200',
    });
    expect(r.earned).toBe(18_000);
  });

  it('rag‘bat mukofoti — tizim yozuvi: hisobdan faqat «Bekor qilish»', () => {
    expect(
      isSystemAdjustment({
        type: PayrollAdjustmentType.BONUS,
        incentiveAwardId: 'award-1',
      }),
    ).toBe(true);
    expect(isSystemAdjustment({ type: PayrollAdjustmentType.BONUS })).toBe(
      false,
    );
  });
});
