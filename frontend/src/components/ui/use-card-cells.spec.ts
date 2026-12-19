import { describe, expect, it } from 'vitest';
import { cardCells } from './use-card-cells';

const heads = ['', '№', 'F.I.Sh', 'Qarz'];
const one = { colSpan: 1 };

describe('cardCells — telefon kartasidagi kataklar', () => {
  it('birinchi nomli katak — sarlavha; raqam yo\'q, nomsiz ustun — belgi', () => {
    expect(cardCells(heads, [one, { colSpan: 1, index: true }, one, one])).toEqual([
      { kind: 'mark', label: '' },
      null,
      { kind: 'title', label: 'F.I.Sh' },
      { kind: 'field', label: 'Qarz' },
    ]);
  });

  it('ochilgan tafsilot qatori (colSpan) nomsiz, to\'liq enda', () => {
    expect(cardCells(heads, [one, { colSpan: 3 }])).toEqual([
      { kind: 'mark', label: '' },
      { kind: 'wide', label: '' },
    ]);
  });
});
