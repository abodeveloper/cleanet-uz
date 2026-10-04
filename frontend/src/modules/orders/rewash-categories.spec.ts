import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { LEGACY_REWASH_CATEGORIES, REWASH_CATEGORIES } from './rewash-categories';

/**
 * Qayta yuvish sabablari — backend `REWASH_CATEGORIES` bilan bir xil, tanlov
 * FAQAT shu ro'yxatdan (yorliqlar lug'atidan emas: unda eski nomlar bor).
 */
const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');

describe('qayta yuvish sabablari (web va mobil)', () => {
  it('backend bilan bir xil', () => {
    expect([...REWASH_CATEGORIES]).toEqual(['stain', 'dust', 'odor', 'residue', 'color', 'other']);
    expect([...LEGACY_REWASH_CATEGORIES]).toEqual(['incomplete', 'damage', 'measure', 'packaging']);
  });

  it('mobil tanlovlar yorliqlar lug‘atidan ro‘yxat tuzmaydi', () => {
    for (const f of [
      '../../../../mobile/app/intake.tsx',
      '../../../../mobile/src/features/tasks/DriverReturnSheet.tsx',
      '../../../../mobile/src/features/orders/OnSiteRewashSheet.tsx',
      '../../../../mobile/src/features/orders/OrderItemActionsSheet.tsx',
    ]) {
      const src = read(f);
      expect(src).not.toContain('Object.entries(labels.rewashCategories)');
      expect(src).toContain('REWASH_CATEGORIES.map(');
    }
  });

  it('web tanlovi — har sabab izohi va «qayta yuvish emas» eslatmasi', () => {
    const fields = read('../../components/orders/RewashCategoryFields.tsx');
    expect(fields).toContain('rewashCategoryHints.');
    expect(fields).toContain("t('tasks.rewashReturn.notRewash')");
  });
});
