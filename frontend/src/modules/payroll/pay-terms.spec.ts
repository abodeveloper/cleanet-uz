import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { payTermsLines, payoutLine } from './pay-terms';
import type { CompensationPlan } from './types';

const t = (key: string, p?: Record<string, string | number>) =>
  p ? `${key}(${Object.values(p).join('|')})` : key;
const opts = {
  money: (v: number) => `${v} so'm`,
  number: (v: number) => String(v),
  unitLabel: (u: string) => (u === 'sq_meter' ? 'm²' : u),
};

const plan = (over: Partial<CompensationPlan['resolved']>, extra: Partial<CompensationPlan> = {}) =>
  ({
    workerRole: 'cashier',
    workRatesEnabled: true,
    serviceRates: [],
    resolved: {
      wageType: 'monthly',
      baseMonthly: 0,
      dailyRate: 0,
      workRatesEnabled: true,
      payModel: 'per_unit',
      percent: 0,
      driverPickupPercent: 0,
      driverDeliveryPercent: 0,
      operatorCommissionPercent: 0,
      operatorPerOrder: 0,
      operatorMinOrderAmount: 0,
      ...over,
    },
    ...extra,
  }) as unknown as CompensationPlan;

describe('maosh sharti — har maosh turi o‘z matni bilan', () => {
  it('kassir: faqat oylik', () => {
    const r = payTermsLines(plan({ baseMonthly: 2_000_000, workRatesEnabled: false }, { workRatesEnabled: false }), t, opts);
    expect(r.structure).toBe('base_only');
    expect(r.lines).toEqual(["payroll.statement.terms.baseMonthly(2000000 so'm)"]);
  });

  it('haydovchi: faqat ish — foizlar', () => {
    const r = payTermsLines(
      plan({ wageType: 'none', driverPickupPercent: 10, driverDeliveryPercent: 5 }, { workerRole: 'driver' }),
      t,
      opts,
    );
    expect(r.structure).toBe('work_only');
    expect(r.lines).toHaveLength(2);
  });

  it('yuvuvchi: xizmat tariflari birligi bilan', () => {
    const r = payTermsLines(
      plan(
        { wageType: 'none' },
        {
          workerRole: 'washer',
          serviceRates: [
            { serviceId: 'a', serviceName: 'Gilam', unitType: 'sq_meter', rate: 2500 },
          ],
        },
      ),
      t,
      opts,
    );
    expect(r.lines).toEqual(['payroll.statement.terms.serviceRates(Gilam 2500/m²)']);
  });

  it('pul qachon: ritm kichik harf bilan va keyingi kun', () => {
    const line = payoutLine(
      { rhythm: 'monthly', nextDay: '2026-10-05' },
      (k, p) => (k.startsWith('compensationPlan.rhythm') ? 'Oyda bir marta' : t(k, p)),
      (d) => d,
    );
    expect(line).toContain('oyda bir marta');
    expect(line).toContain('2026-10-05');
    expect(line).not.toContain('payroll.statement.terms.auto');
  });
});

describe('hisob sahifasi maosh shartini ko‘rsatadi', () => {
  const root = resolve(__dirname, '../../..');
  const read = (f: string) => readFileSync(resolve(root, f), 'utf8');
  it('web va mobil', () => {
    expect(read('src/components/payroll/AccountStatementView.tsx')).toContain('<AccountPlanCard');
    // Xodim sahifasidagi AYNAN o'sha tarif kartasi — ikki xil ko'rinish yo'q.
    expect(read('src/components/payroll/AccountPlanCard.tsx')).toContain('<CompensationPlanCard');
    expect(read('src/components/payroll/EmployeeAccountPanel.tsx')).toContain('plan={plan}');
    expect(read('src/pages/me/MyAccountSelfPage.tsx')).toContain('plan={plan}');
    expect(read('../mobile/src/features/payroll/AccountStatementList.tsx')).toContain('payTermsLines(');
    expect(read('../mobile/app/my-account.tsx')).toContain('plan={plan}');
  });
});

describe('ish haqi tafsiloti — sahifaning o‘zida, oynada emas', () => {
  const root = resolve(__dirname, '../../..');
  const cards = readFileSync(resolve(root, 'src/components/payroll/WorkOrderCards.tsx'), 'utf8');
  const view = readFileSync(resolve(root, 'src/components/payroll/AccountStatementView.tsx'), 'utf8');
  it('sex ishida o‘lcham ustuni, haydovchi/operatorda yo‘q; mijoz ma’lumoti yo‘q', () => {
    expect(cards).toContain('hasShop');
    expect(cards).toContain("t('reports.workforce.dimensions')");
    expect(cards).not.toMatch(/customer/i);
  });
  it('ish haqi va «kutilmoqda» yig‘iladi va ochilganda shu yerda jadval — oyna yo‘q', () => {
    expect(view).toContain('<WorkOrderCards');
    expect(view).toContain('openRows');
    expect(view).not.toMatch(/WorkPayDialog/);
  });
});
