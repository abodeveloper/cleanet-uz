import { describe, expect, it } from 'vitest';
import { buildAuditSummaryLines, parseAuditSnapshot, readableChange } from './audit-snapshot';

/** Jurnalda «[object Object] → [object Object]» chiqmasin (2026-12-23). */
describe('readableChange', () => {
  it('oddiy qiymat o‘zgarmay qoladi', () => {
    const change = { key: 'name', from: 'A', to: 'B' };
    expect(readableChange(change)).toEqual(change);
  });

  it('maydon qoidalarida faqat farq qilgan band qoladi', () => {
    expect(
      readableChange({
        key: 'fieldRules',
        from: { packaging_rack: 'optional', drying_location: 'required' },
        to: { packaging_rack: 'required', drying_location: 'required' },
      }),
    ).toEqual({ key: 'fieldRules', from: { packaging_rack: 'optional' }, to: { packaging_rack: 'required' } });
  });

  it('ichi o‘qilmaydigan obyekt — «o‘zgartirildi»', () => {
    const view = parseAuditSnapshot({
      before: { warehouseLocations: { mode: 'grid', rows: 1 } },
      after: { warehouseLocations: { mode: 'grid', rows: 2 } },
    });
    const lines = buildAuditSummaryLines(view, (_k, v) => String(v), (k) => k, (k) => k);
    expect(lines).toEqual([
      { kind: 'labeled', key: 'warehouseLocations', label: 'warehouseLocations', value: 'finance.audit.summaryChanged' },
    ]);
  });

  it('oddiy ro‘yxat o‘qiladi, obyektlar ro‘yxati — yo‘q', () => {
    expect(readableChange({ key: 'x', from: ['a'], to: ['a', 'b'] })).not.toBeNull();
    expect(readableChange({ key: 'x', from: [], to: [{ id: 1 }] })).toBeNull();
  });
});
