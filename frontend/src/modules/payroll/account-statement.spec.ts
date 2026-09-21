import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  filterStatementDays,
  formatDayKeyRange,
  shiftMonth,
  statementEffect,
  workRowUnits,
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

  it('ish qatorida faqat noldan farqli o‘lchovlar', () => {
    expect(
      workRowUnits({ kind: 'work', day: '2026-09-21', amount: 1, sqm: 12.5, piece: 0, orders: 3 }),
    ).toEqual([
      { key: 'sqm', value: 12.5 },
      { key: 'orders', value: 3 },
    ]);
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
