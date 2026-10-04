import { readFileSync } from 'fs';
import { join } from 'path';
import { UserRole } from '../../../common/enums';
import { PayModel } from '../../../entities/payroll-settings.entity';
import type { PayrollSettings } from '../../../entities/payroll-settings.entity';
import type { CompensationPlan } from '../../../entities/compensation-plan.entity';
import type { Service } from '../../../entities/service.entity';
import type { User } from '../../../entities/user.entity';
import { PayrollService } from '../payroll.service';
import {
  diffWorkRates,
  hasReduction,
  isReductionDiff,
  resolveRateEffective,
  splitFields,
  SETTINGS_RATE_FIELDS,
} from './rate-change-rules';
import { rateDiffLabelUz } from './rate-change-text';

/**
 * Ish tarifi o'zgarishi — «qachondan» va «kimga».
 *
 * Ilgari yangi tarif saqlangan zahoti amal qilardi (kun o'rtasida o'zgarsa
 * bitta kun ikki narxga bo'linardi) va xodimga xabar bormasdi. Bu guard
 * qoidalarni ham, uchala kirish nuqtasi shu eshikdan o'tishini ham
 * tekshiradi.
 */
describe('rate change — qachondan amal qiladi', () => {
  // 2026-09-23 14:00 Toshkent = 09:00Z
  const now = new Date('2026-09-23T09:00:00Z');

  it('berilmasa — ERTADAN, Toshkent 00:00 dan', () => {
    const r = resolveRateEffective(undefined, now);
    expect('error' in r).toBe(false);
    if ('error' in r) return;
    expect(r.immediate).toBe(false);
    // 24-sentabr 00:00 Toshkent = 23-sentabr 19:00Z
    expect(r.at.toISOString()).toBe('2026-09-23T19:00:00.000Z');
  });

  it('«now» — darhol', () => {
    const r = resolveRateEffective('now', now);
    expect(r).toEqual({ at: now, immediate: true });
  });

  it('sana — o‘sha kunning 00:00 i', () => {
    const r = resolveRateEffective('2026-10-01', now);
    if ('error' in r) throw new Error(r.error);
    expect(r.at.toISOString()).toBe('2026-09-30T19:00:00.000Z');
    expect(r.immediate).toBe(false);
  });

  it('bugun yoki o‘tgan kun rad etiladi — orqaga sanalash yo‘q', () => {
    expect('error' in resolveRateEffective('2026-09-23', now)).toBe(true);
    expect('error' in resolveRateEffective('2026-09-01', now)).toBe(true);
  });
});

describe('rate change — farq va pasaytirish', () => {
  it('faqat o‘zgargan qiymat farq bo‘ladi, hisoblash usuli birinchi', () => {
    const diffs = diffWorkRates(
      [
        { key: 'model', field: 'model', value: 'per_unit' },
        {
          key: 'unit:s1:wash',
          field: 'unit',
          value: 1500,
          serviceName: 'Gilam',
        },
        {
          key: 'unit:s2:wash',
          field: 'unit',
          value: 800,
          serviceName: 'Ko‘rpa',
        },
      ],
      [
        { key: 'model', field: 'model', value: 'per_unit' },
        {
          key: 'unit:s1:wash',
          field: 'unit',
          value: 1700,
          serviceName: 'Gilam',
        },
        {
          key: 'unit:s2:wash',
          field: 'unit',
          value: 800,
          serviceName: 'Ko‘rpa',
        },
      ],
    );
    expect(diffs).toHaveLength(1);
    expect(diffs[0]).toMatchObject({
      key: 'unit:s1:wash',
      from: 1500,
      to: 1700,
    });
    expect(hasReduction(diffs)).toBe(false);
  });

  it('tarif kamaysa, ish haqi o‘chsa yoki usul almashsa — pasaytirish', () => {
    expect(
      isReductionDiff({ key: 'u', field: 'unit', from: 1700, to: 1500 }),
    ).toBe(true);
    expect(
      isReductionDiff({
        key: 'model',
        field: 'model',
        from: 'per_unit',
        to: 'off',
      }),
    ).toBe(true);
    expect(
      isReductionDiff({
        key: 'model',
        field: 'model',
        from: 'per_unit',
        to: 'percent',
      }),
    ).toBe(true);
    expect(
      isReductionDiff({
        key: 'model',
        field: 'model',
        from: 'off',
        to: 'per_unit',
      }),
    ).toBe(false);
    // Operatorning minimal summasi OSHSA — kamroq buyurtmaga haq tushadi.
    expect(
      isReductionDiff({
        key: 'm',
        field: 'operatorMinOrderAmount',
        from: 100_000,
        to: 150_000,
      }),
    ).toBe(true);
  });

  it('nol tarifli yangi xizmat — o‘zgarish emas', () => {
    expect(
      diffWorkRates([], [{ key: 'unit:s9:wash', field: 'unit', value: 0 }]),
    ).toEqual([]);
  });

  it('DTO ikkiga bo‘linadi: tarif va qolgani (to‘lov jadvali darhol)', () => {
    const { rate, rest } = splitFields(
      { driverPickupPercent: 8, payoutDay: 5, rewashPenaltyEnabled: true },
      SETTINGS_RATE_FIELDS,
    );
    expect(rate).toEqual({ driverPickupPercent: 8 });
    expect(rest).toEqual({ payoutDay: 5, rewashPenaltyEnabled: true });
  });

  it('Telegram matni — nima, nimadan nimaga', () => {
    expect(
      rateDiffLabelUz({
        key: 'unit:s1:wash',
        field: 'unit',
        from: 1500,
        to: 1700,
        serviceName: 'Gilam yuvish',
        unitType: 'sq_meter',
        side: 'wash',
      }),
    ).toBe("Gilam yuvish (yuvish): 1 500 so'm → 1 700 so'm/m²");
  });
});

describe('rate change — kimga ta’sir qiladi (workRateEntries)', () => {
  // Faqat sof metodlar ishlatiladi — repozitoriyalar kerak emas.
  const payroll = Object.create(PayrollService.prototype) as PayrollService;
  const settings = {
    payModel: PayModel.PER_UNIT,
    washerPercent: '0',
    packagerPercent: '0',
    onSiteWasherPercent: '0',
    driverPickupPercent: '0',
    driverDeliveryPercent: '0',
    operatorCommissionPercent: '0',
    operatorPerOrder: '0',
    operatorMinOrderAmount: '0',
  } as unknown as PayrollSettings;
  const service = (washerRate: string) =>
    ({
      id: 's1',
      name: 'Gilam yuvish',
      unitType: 'sq_meter',
      fulfillmentScope: 'both',
      isActive: true,
      washerRate,
      packagerRate: '500',
      onSiteWasherRate: '0',
    }) as unknown as Service;
  const washer = { id: 'w1', role: UserRole.WASHER } as User;
  const plan = (overrides: CompensationPlan['serviceRateOverrides']) =>
    ({
      workerId: 'w1',
      wageType: 'none',
      inheritRates: overrides == null,
      workRatesEnabled: true,
      payModel: overrides == null ? null : PayModel.PER_UNIT,
      serviceRateOverrides: overrides,
      baseMonthly: '0',
      dailyRate: '0',
    }) as unknown as CompensationPlan;

  const diffFor = (p: CompensationPlan) =>
    diffWorkRates(
      payroll.workRateEntries(washer, settings, p, [service('1500')]),
      payroll.workRateEntries(washer, settings, p, [service('1700')]),
    );

  it('korxona tarifidan foydalanadigan yuvuvchi — farq bor, xabar boradi', () => {
    const diffs = diffFor(plan(null));
    expect(diffs).toHaveLength(1);
    expect(diffs[0]).toMatchObject({ from: 1500, to: 1700, side: 'wash' });
  });

  it('shaxsiy tarifi bor yuvuvchi — farq YO‘Q, xabar bormaydi', () => {
    expect(diffFor(plan([{ serviceId: 's1', rate: 2000 }]))).toEqual([]);
  });
});

describe('rate change — yagona eshik (manba guard)', () => {
  const read = (p: string) => readFileSync(join(__dirname, p), 'utf8');
  const controller = read('../payroll.controller.ts');
  const services = read('../../services/services.service.ts');
  const payroll = read('../payroll.service.ts');
  const svc = read('pay-rate-change.service.ts');

  it('sozlama, xizmat tariflari va xodim rejasi PayRateChangeService orqali', () => {
    expect(controller).toContain('this.rateChanges.updateSettings(dto, user)');
    expect(controller).toContain('this.rateChanges.updateServiceRates(');
    expect(controller).toContain(
      'this.rateChanges.updateCompensationPlan(workerId, dto, user)',
    );
    expect(controller).not.toContain('this.payrollService.updateSettings(');
    expect(controller).not.toContain('this.payrollService.updateServiceRates(');
    expect(controller).not.toContain(
      'this.payrollService.updateCompensationPlan(',
    );
  });

  it('xizmat tahriri xodim tarifini to‘g‘ridan-to‘g‘ri YOZMAYDI', () => {
    const update = services.slice(services.indexOf('async update('));
    expect(update).not.toMatch(
      /service\.(washerRate|packagerRate|onSiteWasherRate)\s*=/,
    );
    expect(update).toContain('this.rateChanges.changeServiceRates(');
  });

  it('simulyatsiya saqlash bilan BIR qoidada (applySettingsDto / applyPlanDto)', () => {
    expect(payroll).toMatch(
      /async updateSettings[\s\S]*?this\.applySettingsDto\(/,
    );
    expect(payroll).toMatch(
      /async updateCompensationPlan[\s\S]*?this\.applyPlanDto\(/,
    );
    expect(svc).toContain('this.payroll.applySettingsDto(');
    expect(svc).toContain('this.payroll.applyPlanDto(');
  });

  it('pasaytirish «hozirdan» — faqat bugungi tuzatish', () => {
    expect(svc).toContain('hasReduction');
    expect(svc).toContain('this.isCorrection(');
  });

  it('scheduler o‘zgarishni ATOMAR egallaydi (ikki marta qo‘llanmaydi)', () => {
    expect(svc).toMatch(
      /update\(\s*\{ id: change\.id, status: PayRateChangeStatus\.SCHEDULED \}/,
    );
  });
});
