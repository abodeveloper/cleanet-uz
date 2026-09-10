import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import {
  WAREHOUSE_ORIGIN_MARKER,
  hasWarehouseOrigin,
  warehouseOriginSlot,
} from './warehouse-origin';

/**
 * Drift-guard: ombor kelib chiqishi belgisi backend bilan bir xil.
 * Ajralib ketsa joy maydoni o'chirilgan korxonada default taqdir
 * yana «qayta yetkazish» bo'lib chiqardi.
 */
describe('ombor kelib chiqishi — frontend', () => {
  it('marker backend bilan bir xil', () => {
    const backend = readFileSync(
      join(
        __dirname,
        '../../../../../backend/src/common/utils/order-storage.util.ts',
      ),
      'utf8',
    );
    expect(backend).toContain(
      `WAREHOUSE_ORIGIN_MARKER = '${WAREHOUSE_ORIGIN_MARKER}'`,
    );
  });

  it('marker taklif slotiga tushmaydi', () => {
    expect(hasWarehouseOrigin(WAREHOUSE_ORIGIN_MARKER)).toBe(true);
    expect(warehouseOriginSlot(WAREHOUSE_ORIGIN_MARKER)).toBeNull();
    expect(warehouseOriginSlot('A1')).toBe('A1');
  });
});
