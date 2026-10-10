import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Multer callbacklari (`destination`, `filename`, `fileFilter`) fayl oqimi
 * hodisasidan chaqiriladi. So'rov tanasi sarlavhalardan KEYIN kelsa (proksi
 * ortida doim shunday) u yerda `TenantContext` bo'sh bo'ladi — serverda
 * profil rasmi «Foydalanuvchi aniqlanmadi» bilan rad etilgan edi, lokalda esa
 * xato sezilmasdi. Kim yuklayotgani `req.user` dan olinadi.
 */
describe('fayl yuklash: foydalanuvchi so‘rovdan olinadi', () => {
  const source = readFileSync(join(__dirname, 'uploads.controller.ts'), 'utf8');

  it('controller TenantContext / tenantService ni multer ichida ishlatmaydi', () => {
    expect(source).not.toMatch(/TenantContext\./);
    const interceptors = source.match(/@UseInterceptors\([\s\S]*?\n {2}\)\n/g);
    expect(interceptors?.length).toBeGreaterThan(0);
    for (const block of interceptors ?? []) {
      expect(block).not.toMatch(/tenantService|TenantContext/);
    }
  });
});
