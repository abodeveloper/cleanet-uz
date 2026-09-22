import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { periodColumns, sumColumns, type PeriodSummary } from './period-summary';

const src = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');

describe('davr ustunlari — ro‘yxat va «Hammasi» jadvali', () => {
  const p: PeriodSummary = {
    opening: 60_000,
    closing: 0,
    totals: {
      earned: 100_000,
      salary: 200_000,
      bonus: 45_000,
      penalty: 20_000,
      expenses: 12_000,
      paid: 330_000,
      cancelled: 5_000,
      cancelledBonus: 15_000,
      cancelledPenalty: 20_000,
    },
  };
  // Backend: closing = opening + salary + earned + bonus − penalty + expenses − paid + cancelled
  p.closing =
    p.opening + 200_000 + 100_000 + 45_000 - 20_000 + 12_000 - 330_000 + 5_000;

  it('qator chapdan o‘ngga qo‘shilsa AYNAN oxirgi ustun chiqadi', () => {
    const c = periodColumns(p);
    expect(c.earned).toBe(300_000);
    // Bekor qilingani o'z ustunidan ayriladi — alohida ustun yo'q.
    expect(c.bonus).toBe(30_000);
    expect(c.penalty).toBe(0);
    expect(c.opening + c.earned + c.bonus - c.penalty + c.expenses - c.paid).toBe(c.closing);
  });

  it('jami — ustunlar yig‘indisi', () => {
    const c = periodColumns(p);
    expect(sumColumns([c, c]).paid).toBe(660_000);
  });

  it('ro‘yxat ham, xodim sahifasi ham bitta tanlagich va bitta formula', () => {
    const list = src('pages/EmployeeAccountsPage.tsx');
    const view = src('components/payroll/AccountStatementView.tsx');
    for (const s of [list, view]) {
      expect(s).toMatch(/<PeriodSwitcher/);
      expect(s).toMatch(/periodColumns\(/);
    }
    // Ro'yxat davrni serverdan so'raydi — «hamma vaqt» jamlanmasi qaytib kelmasin.
    expect(list).toMatch(/useEmployeeAccounts\(monthParam\)/);
    expect(list).not.toMatch(/r\.bonusTotal|r\.penaltyTotal|r\.pocketExpensesTotal/);
  });
});
