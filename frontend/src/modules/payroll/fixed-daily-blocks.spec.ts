import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { daysWithoutFixedDaily, fixedDailyBlocks, type StatementDay } from './account-statement';

/**
 * «Har kuni» kunlik stavka — davr ichida BITTA blok. Har kalendar kun uchun
 * bir xil «Kunlik maosh +70 000» qatori ko'chirmani oyiga 30 ta bir xil
 * satr bilan to'ldirardi (tekshiruvda topilgan).
 */
const day = (d: string, rows: unknown[]): StatementDay =>
  ({ day: d, closing: 0, rows }) as unknown as StatementDay;

describe('«har kuni» stavka bloki', () => {
  const days = [
    day('2026-09-21', [{ kind: 'daily', amount: 70000, dailyRate: 70000, dailyFixed: true }]),
    day('2026-09-20', [
      { kind: 'daily', amount: 70000, dailyRate: 70000, dailyFixed: true },
      { kind: 'work', amount: 25000 },
    ]),
    day('2026-09-19', [{ kind: 'daily', amount: 80000, dailyRate: 80000 }]),
  ];

  it('har kuni qatorlar bitta blokka, ishlagan kun qatorlari kunlarda', () => {
    expect(fixedDailyBlocks(days)).toEqual([
      { from: '2026-09-20', to: '2026-09-21', days: 2, rate: 70000, amount: 140000 },
    ]);
    const rest = daysWithoutFixedDaily(days);
    expect(rest.map((d) => d.day)).toEqual(['2026-09-20', '2026-09-19']);
    expect(rest[0]!.rows).toHaveLength(1);
  });

  it('web va mobil ko‘chirma blokni chizadi va haftalik davrni biladi', () => {
    const root = join(__dirname, '..', '..', '..', '..');
    const web = readFileSync(join(root, 'frontend/src/components/payroll/AccountStatementView.tsx'), 'utf8');
    const mobile = readFileSync(join(root, 'mobile/src/features/payroll/AccountStatementList.tsx'), 'utf8');
    for (const src of [web, mobile]) {
      expect(src).toContain('fixedDailyBlocks(');
      expect(src).toContain('payroll.statement.periodOpening');
    }
    const switcher = readFileSync(join(root, 'frontend/src/components/payroll/PeriodSwitcher.tsx'), 'utf8');
    expect(switcher).toContain('WeekSwitcher');
  });
});
