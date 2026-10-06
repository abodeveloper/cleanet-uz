import { describe, expect, it } from 'vitest';
import { transferLines } from './transfer-lines';

const main = { id: 'm', kind: 'cash_drawer' as const, userName: null };
const abbos = { id: 'a', kind: 'owner_cash' as const, userName: 'Abbos' };
const jasur = { id: 'j', kind: 'owner_cash' as const, userName: 'Jasur' };

describe('transferLines — o‘tkazmalar kimdan / kimga', () => {
  it('qarshi tomon bo‘yicha yig‘adi: avval kelgan, keyin berilgan (katta summa tepada)', () => {
    const lines = transferLines([
      { direction: 'out', amount: '790000', from: main, to: abbos },
      { direction: 'out', amount: '200000', from: main, to: abbos },
      { direction: 'out', amount: '100000', from: main, to: jasur },
      { direction: 'in', amount: '200000', from: abbos, to: main },
    ]);
    expect(lines.map((l) => [l.direction, l.counterpart?.id, l.amount])).toEqual([
      ['in', 'a', 200000],
      ['out', 'a', 990000],
      ['out', 'j', 100000],
    ]);
  });

  it('qatorlar yig‘indisi jamiga teng — qarshi tomoni yo‘q eski yozuv alohida qator', () => {
    const lines = transferLines([{ direction: 'out', amount: '100', from: main, to: abbos }], {
      in: 0,
      out: 150,
    });
    expect(lines).toEqual([
      { direction: 'out', counterpart: abbos, amount: 100 },
      { direction: 'out', counterpart: null, amount: 50 },
    ]);
  });
});
