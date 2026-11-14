import { describe, expect, it } from 'vitest';
import { readTable, tableExportRows } from './answer-table';

const lines = [
  'Kechikkan buyurtmalar:',
  '| Buyurtma | Mijoz | Summa |',
  '|---|:---|---:|',
  '| **#2** | Sardor | 360 000 |',
  '| #9 | Abbos |',
  'Xulosa matni',
];

describe('javobdagi jadval', () => {
  it('sarlavha + ajratuvchi bo‘lsa jadval, qisqa qator to‘ldiriladi', () => {
    const r = readTable(lines, 1);
    expect(r?.end).toBe(5);
    expect(r?.table.header).toEqual(['Buyurtma', 'Mijoz', 'Summa']);
    expect(r?.table.rows).toEqual([
      ['**#2**', 'Sardor', '360 000'],
      ['#9', 'Abbos', ''],
    ]);
  });

  it('ajratuvchisiz qator (oqimda yarim kelgan) jadval emas', () => {
    expect(readTable(['| Buyurtma | Mijoz |', 'matn'], 0)).toBeNull();
    expect(readTable(['oddiy matn'], 0)).toBeNull();
  });

  it('Excel qatorlarida markdown yo‘q, bir xil ustun nomi to‘qnashmaydi', () => {
    const { headers, rows } = tableExportRows({
      header: ['Summa', 'Summa'],
      rows: [['**10**', '20']],
    });
    expect(headers).toEqual(['Summa', 'Summa (2)']);
    expect(rows).toEqual([{ Summa: '10', 'Summa (2)': '20' }]);
  });
});
