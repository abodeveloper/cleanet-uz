import { readFileSync } from 'fs';
import { join } from 'path';
import { StaffPenaltyType } from '../../common/enums';
import { PayrollAdjustmentType } from '../../entities/payroll-adjustment.entity';
import { adjustmentRemoval, isSystemAdjustment } from './adjustment-removal';

describe('mukofot/jarimani olib tashlash qoidasi', () => {
  const manual = { system: false, cancelled: false };

  it('muhrlanmagan oydagi qo‘lda yozuv — o‘chiriladi', () => {
    expect(
      adjustmentRemoval({
        ...manual,
        recordedKey: '2026-09-21',
        openFromKey: '2026-09-01',
      }),
    ).toBe('delete');
  });

  it('muhrlangan oydagi yozuv — faqat bekor qilinadi', () => {
    expect(
      adjustmentRemoval({
        ...manual,
        recordedKey: '2026-08-31',
        openFromKey: '2026-09-01',
      }),
    ).toBe('cancel');
    // Hammasi muhrlangan (oyna yo'q).
    expect(
      adjustmentRemoval({
        ...manual,
        recordedKey: '2026-09-21',
        openFromKey: null,
      }),
    ).toBe('cancel');
  });

  it('tizim yozgan jarima — hech qachon o‘chirilmaydi', () => {
    expect(
      adjustmentRemoval({
        system: true,
        cancelled: false,
        recordedKey: '2026-09-21',
        openFromKey: '2026-09-01',
      }),
    ).toBe('cancel');
  });

  it('bekor qilingani — ikkinchi marta hech narsa qilinmaydi', () => {
    expect(
      adjustmentRemoval({
        ...manual,
        cancelled: true,
        recordedKey: '2026-09-21',
        openFromKey: '2026-09-01',
      }),
    ).toBe('none');
  });

  it('tizim yozgani manbadan aniqlanadi', () => {
    const penalty = PayrollAdjustmentType.PENALTY;
    expect(
      isSystemAdjustment({
        type: penalty,
        penaltyType: StaffPenaltyType.REWASH,
      }),
    ).toBe(true);
    expect(
      isSystemAdjustment({
        type: penalty,
        penaltyType: StaffPenaltyType.WAIVER_REJECTED,
      }),
    ).toBe(true);
    expect(
      isSystemAdjustment({
        type: penalty,
        penaltyType: StaffPenaltyType.LOST_ITEM,
        lossCaseId: 'x',
      }),
    ).toBe(true);
    expect(
      isSystemAdjustment({
        type: penalty,
        penaltyType: StaffPenaltyType.OTHER,
        paymentId: 'p',
      }),
    ).toBe(true);
    expect(
      isSystemAdjustment({
        type: penalty,
        penaltyType: StaffPenaltyType.DISCIPLINE,
      }),
    ).toBe(false);
    expect(isSystemAdjustment({ type: PayrollAdjustmentType.BONUS })).toBe(
      false,
    );
  });
});

describe('servis qoidaga ulangan', () => {
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');
  const fn = (name: string) =>
    service.slice(
      service.indexOf(`  async ${name}(`),
      service.indexOf(`  async ${name}(`) + 4000,
    );

  it('o‘chirish qoidani tekshiradi, kassa qulfi faqat naqd pulda', () => {
    const del = fn('deleteAdjustment');
    expect(del).toContain('this.adjustmentRemovalOf(');
    expect(del).toContain("!== 'delete'");
    expect(del).toMatch(
      /if \(adj\.employeePaymentId\)\s*\{\s*await this\.periodLock\.assertOpen/,
    );
  });

  it('bekor qilishda sabab majburiy va daftar teskari yoziladi', () => {
    const cancel = fn('cancelAdjustment');
    expect(cancel).toContain('cancelReason');
    expect(cancel).toContain('reverseByRef');
  });

  it('bekor qilingan yozuv yig‘indilarga kirmaydi', () => {
    for (const file of [
      '../losses/losses.service.ts',
      '../reports/reports.service.ts',
      '../orders/order-query.service.ts',
    ]) {
      const src = readFileSync(join(__dirname, file), 'utf8');
      expect(src).toContain('a.cancelled_at IS NULL');
    }
    expect(service).toContain("andWhere('a.cancelled_at IS NULL')");
    expect(service).toContain(
      'const activeAdjustments = adjustments.filter((a) => !a.cancelledAt);',
    );
  });
});
