import { diffFields, hasChanges } from './field-diff.util';

describe('diffFields', () => {
  it('faqat o‘zgargan maydonni qaytaradi', () => {
    expect(
      diffFields({ a: 1, b: 'x' }, { a: 2, b: 'x' }),
    ).toEqual({ a: { from: '1', to: '2' } });
  });

  it('bo‘sh satr va undefined — null bilan bir xil', () => {
    expect(diffFields({ note: '' }, { note: null })).toEqual({});
    expect(diffFields({ note: undefined }, { note: null })).toEqual({});
  });

  it('pul ustuni string bo‘lsa ham raqam bilan solishtiriladi', () => {
    // TypeORM '50000.00' qaytaradi, DTO'dan 50000 keladi — o'zgarish emas.
    expect(diffFields({ price: '50000.00' }, { price: 50000 })).toEqual({});
    expect(diffFields({ price: '50000.00' }, { price: 65000 })).toEqual({
      price: { from: '50000.00', to: '65000' },
    });
  });

  it('sana ISO satrga keltiriladi', () => {
    const d = new Date('2026-08-20T10:00:00.000Z');
    expect(diffFields({ at: d }, { at: d })).toEqual({});
    expect(diffFields({ at: null }, { at: d })).toEqual({
      at: { from: null, to: '2026-08-20T10:00:00.000Z' },
    });
  });

  it('fields ro‘yxati berilsa faqat shular tekshiriladi', () => {
    const changes = diffFields(
      { a: 1, secret: 'eski' },
      { a: 2, secret: 'yangi' },
      ['a'],
    );
    expect(changes).toEqual({ a: { from: '1', to: '2' } });
  });

  it('JSONB obyektlar mazmuni bo‘yicha solishtiriladi', () => {
    // Sozlama ustunlari (action_permissions, field_rules) — obyekt. Havola
    // bo'yicha solishtirilganda bir xil obyekt ham «o'zgardi» bo'lib,
    // nazorat jurnaliga soxta yozuv tushardi.
    const before = { rules: { packaging_rack: 'required', intake: 'off' } };
    const after = { rules: { intake: 'off', packaging_rack: 'required' } };
    expect(diffFields(before, after)).toEqual({});

    expect(
      diffFields({ roles: ['packager', 'washer'] }, { roles: ['packager'] }),
    ).toEqual({ roles: { from: ['packager', 'washer'], to: ['packager'] } });
  });

  it('hasChanges bo‘sh farqni ajratadi', () => {
    expect(hasChanges({})).toBe(false);
    expect(hasChanges({ a: { from: 1, to: 2 } })).toBe(true);
  });
});
