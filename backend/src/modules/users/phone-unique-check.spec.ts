import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Telefon butun tizimda noyob — egasi BOSHQA korxonada bo'lishi mumkin.
 * Korxona xodimi so'rovida uni `findOne` bilan tekshirish yozuvni yuklaydi
 * va `TenantSubscriber.afterLoad` «boshqa korxona ma'lumoti» deb 403
 * («Ma'lumotga ruxsat yo'q») beradi — odam «telefon band» o'rniga
 * tushunarsiz xato ko'rardi (yangi xodim qo'shishda shunday bo'lgan).
 * Tekshiruv yozuvni yuklamaydigan `exists` bilan bo'lsin.
 */
describe('telefon bandligi — yozuv yuklanmaydi', () => {
  const files = ['users.service.ts', '../auth/auth.service.ts'];
  it.each(files)('%s: bandlik tekshiruvi exists bilan', (f) => {
    const src = readFileSync(join(__dirname, f), 'utf8');
    // Kirish (login) `findOne` qiladi — u yerda korxona konteksti hali yo'q
    // va foydalanuvchining o'zi kerak. Taqiq faqat BANDLIK tekshiruviga.
    expect(src).not.toMatch(
      /(?:exists|phoneTaken) = await this\.userRepo\.findOne/,
    );
    expect(src).toMatch(
      /userRepo\.exists\(\{\s*where:\s*\{\s*phone: dto\.phone/,
    );
  });
});
