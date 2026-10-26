import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { reorderDeliveryStopsByIndex } from './delivery-route';

describe('yetkazish reysi — sudrab tartib', () => {
  it('indeks bo‘yicha ko‘chiradi', () => {
    expect(reorderDeliveryStopsByIndex(['a', 'b', 'c'], 0, 2)).toEqual([
      'b',
      'c',
      'a',
    ]);
    expect(reorderDeliveryStopsByIndex(['a', 'b', 'c'], 2, 0)).toEqual([
      'c',
      'a',
      'b',
    ]);
    expect(reorderDeliveryStopsByIndex(['a', 'b'], 1, 1)).toBeNull();
  });

  it('backend bilan bir xil funksiya nomi', () => {
    const backend = readFileSync(
      join(
        __dirname,
        '../../../../../backend/src/modules/orders/delivery-route.ts',
      ),
      'utf8',
    );
    expect(backend).toContain('export function reorderDeliveryStopsByIndex');
  });
});
