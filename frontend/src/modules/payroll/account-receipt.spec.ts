import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildAccountReceipt,
  buildEarnedDetails,
  formatDayKeyRange,
  isWholeMonthRange,
  receiptLineEntries,
} from './account-receipt';

const UZ = [
  'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
  'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr',
];

describe('kvitansiya — «Ishlab topilgan» manbalari', () => {
  it('manbalar yig‘indisi ishlab topilganga teng', () => {
    const details = buildEarnedDetails({
      openFrom: '2026-08-01',
      openTo: '2026-09-21',
      base: [
        { from: '2026-09-17', to: '2026-09-21', wageType: 'daily', rate: '150000.00', days: 2, amount: '300000.00' },
      ],
      work: { amount: '32900.00', sqm: 0, kg: 0, piece: 0, pickups: 0, deliveries: 0, orders: 5 },
      other: null,
      sealed: [{ from: '2026-08-01', to: '2026-08-31', amount: '1000000.00' }],
    });
    expect(details.map((d) => d.kind)).toEqual(['daily', 'work', 'sealed']);
    expect(details.reduce((s, d) => s + d.amount, 0)).toBe(1_332_900);
    const work = details.find((d) => d.kind === 'work');
    // Nol o'lchovlar chiqmaydi — «0 m² · 0 dona» shovqin.
    expect(work && 'units' in work ? work.units : []).toEqual([
      { key: 'orders', value: 5 },
    ]);
  });

  it('manba yo‘q bo‘lsa bo‘sh ro‘yxat (ekranda «hozircha ish yo‘q»)', () => {
    expect(buildEarnedDetails(undefined)).toEqual([]);
    expect(
      buildEarnedDetails({ openFrom: null, openTo: null, base: [], work: null, other: null, sealed: [] }),
    ).toEqual([]);
  });

  it('mukofot/jarima/berilgan — jurnal yozuvlaridan, eng yangisi tepada', () => {
    const tx = [
      { id: '1', kind: 'penalty', date: '2026-09-17', amount: '25000' },
      { id: '2', kind: 'penalty', date: '2026-09-19', amount: '100000' },
      { id: '3', kind: 'advance', date: '2026-09-19', amount: '100000' },
      { id: '4', kind: 'bonus_payout', date: '2026-09-13', amount: '150000' },
      { id: '5', kind: 'penalty', date: '2026-09-17', amount: '30000' },
      { id: '6', kind: 'penalty', date: '2026-09-10', amount: '5000' },
    ];
    const pen = receiptLineEntries('penalty', tx);
    expect(pen.shown.map((x) => x.id)).toEqual(['2', '1', '5']);
    expect(pen.more).toBe(1);
    expect(receiptLineEntries('paid', tx).shown.map((x) => x.id)).toEqual(['3', '4']);
    expect(receiptLineEntries('earned', tx).shown).toEqual([]);
  });

  it('kvitansiya qatorlari qoldiqqa aynan yig‘iladi', () => {
    const r = buildAccountReceipt({
      earned: '154900', bonusTotal: '200000', penaltyTotal: '155000',
      pocketExpensesTotal: '250000', paid: '160000', balance: '289900',
    });
    expect(r.lines.reduce((s, l) => s + l.sign * l.amount, 0)).toBe(r.balance);
  });
});

describe('kun oralig‘i matni', () => {
  it('bir oy, ikki oy, bitta kun, ikki yil', () => {
    expect(formatDayKeyRange('2026-09-17', '2026-09-21', UZ)).toBe('17–21 sentabr');
    expect(formatDayKeyRange('2026-08-28', '2026-09-03', UZ)).toBe('28 avgust – 3 sentabr');
    expect(formatDayKeyRange('2026-09-21', '2026-09-21', UZ)).toBe('21 sentabr');
    expect(formatDayKeyRange('2025-12-30', '2026-01-02', UZ)).toBe(
      '30 dekabr 2025 – 2 yanvar 2026',
    );
    expect(formatDayKeyRange('2026-09-17', '2026-09-21', ['', '', '', '', '', '', '', '', 'September'], true)).toBe(
      'September 17–21',
    );
  });

  it('to‘liq oy aniqlanadi', () => {
    expect(isWholeMonthRange('2026-02-01', '2026-02-28')).toBe(true);
    expect(isWholeMonthRange('2026-09-01', '2026-09-21')).toBe(false);
  });
});

describe('kvitansiya ekranlari manbani ko‘rsatadi', () => {
  const root = resolve(__dirname, '../../..');
  it('web va mobil `buildEarnedDetails` va `receiptLineEntries` ni chaqiradi', () => {
    for (const file of [
      'src/components/payroll/AccountReceipt.tsx',
      '../mobile/src/features/payroll/AccountReceiptRows.tsx',
    ]) {
      const src = readFileSync(resolve(root, file), 'utf8');
      expect(src, file).toContain('buildEarnedDetails(');
      expect(src, file).toContain('receiptLineEntries(');
    }
  });
});
