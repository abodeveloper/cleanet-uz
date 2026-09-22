import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  filterStatementDays,
  formatDayKeyRange,
  shiftMonth,
  statementEffect,
  groupWorkLines,
  workDetailFormula,
  splitDayIncome,
  aggregateOrderDetails,
  salaryBlocks,
  daysWithoutSalary,
  type StatementDay,
} from './account-statement';

const UZ = [
  'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
  'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr',
];

describe('ko‘chirma — qoldiqqa ta‘sir backend bilan bir xil', () => {
  it('jarima va berilgan pul ayiriladi, naqd mukofot 0', () => {
    expect(statementEffect({ kind: 'work', day: '2026-09-01', amount: 100 })).toBe(100);
    expect(statementEffect({ kind: 'penalty', day: '2026-09-01', amount: 30 })).toBe(-30);
    expect(statementEffect({ kind: 'payout', day: '2026-09-01', amount: 50 })).toBe(-50);
    expect(
      statementEffect({ kind: 'bonus', day: '2026-09-01', amount: 70, paidOut: true }),
    ).toBe(0);
    expect(statementEffect({ kind: 'adjustment', day: '2026-09-01', amount: -5 })).toBe(-5);
  });
});

describe('filtrlar', () => {
  const days: StatementDay[] = [
    {
      day: '2026-09-21',
      closing: 0,
      rows: [
        { kind: 'work', day: '2026-09-21', amount: 100 },
        { kind: 'salary', day: '2026-09-21', amount: 100 },
        { kind: 'penalty', day: '2026-09-21', amount: 10 },
      ],
    },
    {
      day: '2026-09-20',
      closing: 0,
      rows: [{ kind: 'bonus', day: '2026-09-20', amount: 150, paidOut: true }],
    },
  ];

  it('«Ish» oklad bilan birga, bo‘sh kun tushib qoladi', () => {
    const work = filterStatementDays(days, 'work');
    expect(work).toHaveLength(1);
    expect(work[0]!.rows.map((r) => r.kind)).toEqual(['work', 'salary']);
  });

  it('naqd mukofot «Berildi» da ham ko‘rinadi — pul kassadan chiqqan', () => {
    const paid = filterStatementDays(days, 'payout');
    expect(paid.map((d) => d.day)).toEqual(['2026-09-20']);
  });
});

describe('yordamchilar', () => {
  it('oy almashtirish yil chegarasidan o‘tadi', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2025-12', 1)).toBe('2026-01');
  });

  it('buyurtmadagi ish rol bo‘yicha, ish oqimi tartibida', () => {
    const groups = groupWorkLines([
      { role: 'packager', service: 'Gilam', unit: 'sq_meter', measure: 6 },
      { role: 'washer', service: 'Gilam', unit: 'sq_meter', measure: 12 },
      { role: 'pickup', service: null, unit: null, measure: 0 },
    ]);
    expect(groups.map((g) => g.role)).toEqual(['pickup', 'washer', 'packager']);
    // Haydovchida xizmat yo'q — faqat rol nomi.
    expect(groups[0]!.items).toEqual([]);
  });

  it('oylik ulushlari bitta blokka yig‘iladi, kunlardan chiqadi', () => {
    const days = [
      {
        day: '2026-09-21',
        closing: 0,
        rows: [{ kind: 'salary' as const, day: '2026-09-21', amount: 83_335, from: '2026-09-17', to: '2026-09-21', days: 5, rate: 2_500_000 }],
      },
      {
        day: '2026-09-17',
        closing: 0,
        rows: [
          { kind: 'salary' as const, day: '2026-09-17', amount: 83_333, from: '2026-09-17', to: '2026-09-21', days: 5, rate: 2_500_000 },
          { kind: 'work' as const, day: '2026-09-17', amount: 29_600 },
        ],
      },
    ];
    expect(salaryBlocks(days)).toEqual([
      { from: '2026-09-17', to: '2026-09-21', days: 5, rate: 2_500_000, amount: 166_668 },
    ]);
    // «Bugun: Oylik maosh» kabi qator qolmasin — faqat ish kuni qoladi.
    expect(daysWithoutSalary(days).map((d) => d.day)).toEqual(['2026-09-17']);
  });

  it('«qanday hisoblandi» formulasi — tarif, foiz, operator va ulush', () => {
    const f = {
      money: (v: number) => `${v}`,
      number: (v: number) => `${v}`,
      unitLabel: (u: string) => (u === 'sq_meter' ? 'm²' : u),
      share: (pct: number) => `${pct}% ulush`,
    };
    const base = {
      role: 'washer' as const, itemCode: '2-1', service: 'Gilam', unit: 'sq_meter',
      measure: 6, share: 1, unitRate: 2500, percent: null, base: null, perOrder: null, amount: 15000,
    };
    expect(workDetailFormula(base, f)).toBe('6 m² × 2500');
    expect(workDetailFormula({ ...base, share: 0.5 }, f)).toBe('6 m² × 2500 × 50% ulush');
    expect(
      workDetailFormula({ ...base, role: 'delivery', unitRate: null, percent: 5, base: 280000, unit: null }, f),
    ).toBe('280000 × 5%');
    expect(
      workDetailFormula({ ...base, role: 'operator', unitRate: null, percent: 1, base: 270000, perOrder: 5000 }, f),
    ).toBe('270000 × 1% + 5000');
  });

  it('kun daromadi — kunlik maosh + ish haqi bitta kartada, jami bilan', () => {
    const rows = [
      { kind: 'daily' as const, day: 'd', amount: 150_000, dailyRate: 150_000 },
      { kind: 'work' as const, day: 'd', amount: 21_400 },
      { kind: 'penalty' as const, day: 'd', amount: 10_000 },
    ];
    const r = splitDayIncome(rows);
    expect(r.income?.total).toBe(171_400);
    expect(r.others.map((x) => x.kind)).toEqual(['penalty']);
    expect(splitDayIncome([rows[2]!]).income).toBeNull();
  });

  it('bir xil xizmat va tarif buyumlari bitta jadval qatoriga yig‘iladi', () => {
    const d = {
      role: 'washer' as const, itemCode: '3-2', service: 'Ko‘rpacha', unit: 'piece',
      measure: 1, share: 1, unitRate: 8000, percent: null, base: null, perOrder: null, amount: 8000,
    };
    const lines = aggregateOrderDetails({
      id: 'o', number: 3, amount: 46_000, lines: [],
      details: [d, { ...d, itemCode: '3-3' }, { ...d, service: 'Gilam', unit: 'sq_meter', measure: 12, unitRate: 2500, amount: 30_000 }],
    });
    expect(lines).toHaveLength(2);
    expect(lines[0]!.detail.measure).toBe(2);
    expect(lines[0]!.detail.amount).toBe(16_000);
  });

  it('kun oralig‘i matni', () => {
    expect(formatDayKeyRange('2026-09-17', '2026-09-21', UZ)).toBe('17–21 sentabr');
    expect(formatDayKeyRange('2026-08-28', '2026-09-03', UZ)).toBe('28 avgust – 3 sentabr');
    expect(formatDayKeyRange('2026-09-21', '2026-09-21', UZ)).toBe('21 sentabr');
    expect(formatDayKeyRange('2025-12-30', '2026-01-02', UZ)).toBe(
      '30 dekabr 2025 – 2 yanvar 2026',
    );
  });
});

describe('hisob ekranlari — bitta ko‘chirma', () => {
  const root = resolve(__dirname, '../../..');
  const read = (f: string) => readFileSync(resolve(root, f), 'utf8');

  it('web va mobil ko‘chirmani chizadi, eski kvitansiya/tablar qaytmagan', () => {
    expect(read('src/pages/EmployeeAccountDetailPage.tsx')).toContain('<AccountStatementView');
    expect(read('src/pages/me/MyAccountSelfPage.tsx')).toContain('<AccountStatementView');
    expect(read('../mobile/app/my-account.tsx')).toContain('<AccountStatementList');
    expect(read('../mobile/app/payroll/accounts/[workerId].tsx')).toContain(
      '<AccountStatementList',
    );
    // Yakunlanmagan buyurtmadagi ish va «Ish» qatorining buyurtmalari —
    // ikkala platformada ham.
    expect(read('src/components/payroll/AccountStatementView.tsx')).toContain('pendingWork');
    expect(read('src/components/payroll/AccountStatementView.tsx')).toContain('orderRefs');
    expect(read('../mobile/src/features/payroll/AccountStatementList.tsx')).toContain('pendingWork');
    expect(read('../mobile/src/features/payroll/AccountStatementList.tsx')).toContain('orderRefs');
    // Ilgari bitta hisob uch xil ko'rinishda turardi.
    expect(existsSync(resolve(root, 'src/components/payroll/AccountReceipt.tsx'))).toBe(false);
    expect(existsSync(resolve(root, 'src/components/payroll/AccountSideSections.tsx'))).toBe(false);
  });
});
