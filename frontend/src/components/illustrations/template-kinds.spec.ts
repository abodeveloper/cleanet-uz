import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ITEM_KIND_OPTIONS } from '@/modules/services';
import { SERVICE_KINDS, serviceKindOf } from './service-kind';

describe('Kategoriya rasmlari', () => {
  it('ro‘yxat server, forma va rasmda bir xil', () => {
    const src = readFileSync(resolve(__dirname, '../../../../backend/src/common/settings/service-catalog.ts'), 'utf8');
    const block = /SERVICE_ITEM_KINDS = \[([\s\S]*?)\]/.exec(src)![1];
    const server = [...block.matchAll(/'(\w+)'/g)].map((m) => m[1]);
    expect([...SERVICE_KINDS]).toEqual(server);
    expect([...ITEM_KIND_OPTIONS]).toEqual(server);
  });

  it('o‘z turi ustun, noma’lumi nomdan', () => {
    expect(serviceKindOf('toy', 'Gilam')).toBe('toy');
    expect(serviceKindOf('yangi', 'Adyol')).toBe('blanket');
    expect(serviceKindOf(null, 'Ko‘rpacha')).toBe('quilt');
  });
});
