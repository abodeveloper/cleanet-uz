import { readFileSync } from 'fs';
import { join } from 'path';
import {
  LEGACY_REWASH_CATEGORIES,
  REWASH_CATEGORIES,
  RewashCategory,
} from '../../common/enums';

/**
 * Qayta yuvish sababi — FAQAT yuvish sifati. Ilgari «Noto'g'ri o'lcham»,
 * «Qadoq» va «Shikast» ham tanlanardi: buyum yuvish navbatiga qaytar,
 * yuvuvchidan jarima va ish haqi ushlanardi — uning aybi bo'lmagan xato uchun.
 */
describe('qayta yuvish sabablari', () => {
  it('tanlanadiganlar — faqat yuvish sifati', () => {
    expect(REWASH_CATEGORIES).toEqual([
      RewashCategory.STAIN,
      RewashCategory.DUST,
      RewashCategory.ODOR,
      RewashCategory.RESIDUE,
      RewashCategory.COLOR,
      RewashCategory.OTHER,
    ]);
    for (const legacy of LEGACY_REWASH_CATEGORIES) {
      expect(REWASH_CATEGORIES).not.toContain(legacy);
    }
  });

  it('server eski sababni qabul qilmaydi — tekshiruv ro‘yxat bo‘yicha', () => {
    const dto = readFileSync(join(__dirname, 'dto', 'order.dto.ts'), 'utf8');
    expect(dto).not.toContain('@IsEnum(RewashCategory');
    expect(dto).toContain('@IsIn(REWASH_CATEGORIES)');
  });

  it('eski qiymatlar enumda qoladi — tarix o‘qiladi', () => {
    expect(Object.values(RewashCategory)).toEqual(
      expect.arrayContaining(['incomplete', 'damage', 'measure', 'packaging']),
    );
  });
});
