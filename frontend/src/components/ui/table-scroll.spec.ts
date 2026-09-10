import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { cn } from '@/lib/utils';

/**
 * Drift-guard: JADVAL TOR EKRANDA SCROLL BO'LSIN.
 *
 * `cn` — tailwind-merge, ya'ni qarama-qarshi utilitalardan OXIRGISI
 * yutadi. Shu sababli `inset` variantiga qo'shilgan `overflow-hidden`
 * asosiy `overflow-auto` ni jimgina o'chirib qo'ygan edi: jadval
 * kesilar, o'ng ustunlarga (summa, joylar, amallar) telefon yoki
 * kichiklashtirilgan brauzerda umuman yetib bo'lmasdi.
 *
 * Xato jimgina bo'lgani uchun guard kerak — ko'rinishida hech qanday
 * xato belgisi yo'q, shunchaki ustunlar yo'q bo'lib qoladi.
 */
describe('jadval konteyneri — scroll yo‘qolmasin', () => {
  const source = readFileSync(join(__dirname, 'table.tsx'), 'utf8');

  it('`inset` variant overflow’ni bosib ketmaydi', () => {
    // Komponent qanday chizsa, guard ham xuddi shunday hisoblaydi —
    // haqiqiy tailwind-merge bilan, taxmin bilan emas.
    const insetClasses = source.match(/inset &&\s*\n\s*"([^"]+)"/)?.[1];
    expect(insetClasses, 'inset variant sinfi topilmadi').toBeTruthy();

    const merged = cn(
      'table-scroll relative w-full overflow-auto',
      insetClasses,
    );
    expect(merged).toContain('overflow-auto');
    expect(merged).not.toContain('overflow-hidden');
  });

  it('konteyner scroll qiladigan qilib e’lon qilingan', () => {
    expect(source).toContain('overflow-auto');
  });
});
