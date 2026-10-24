import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { UserRole } from '../../../common/enums';
import { ASSISTANT_PAGES_MAX, pagesForRole } from './assistant-nav-links';

/**
 * Drift-guard: AI yordamchining zaxira sahifa lug‘ati (`PAGES`) foydalanuvchi
 * MENYUSI bilan mos bo‘lsin.
 *
 * Asosiy manba — mijoz har so‘rovda yuboradigan menyu (`getAssistantPages`).
 * Bu ro‘yxat esa eski mijoz/mobil uchun zaxira, shuning uchun u ham
 * haqiqatga yaqin turishi kerak.
 *
 * MUHIM: solishtirish `App.tsx` MARSHRUTLARI bilan emas, `role-access.ts`
 * MENYUSI bilan olib boriladi. Marshrutga ruxsat bo‘lishi sahifa menyuda bor
 * degani emas: `/my-reports` ochiladi, lekin hech kimning menyusida yo‘q —
 * shu farqni sezmaslik AI ni «Mening hisobotim» deb yo‘q sahifani aytishga
 * olib kelgan edi.
 */
describe('assistant sahifa lug‘ati ↔ foydalanuvchi menyusi', () => {
  const menuHrefs = readMenuHrefs();

  const vocabularyHrefs = new Set(
    Object.values(UserRole).flatMap((role) =>
      pagesForRole(role).map((p) => p.href),
    ),
  );

  it('lug‘atda menyuda yo‘q sahifa bo‘lmaydi (fantom sahifa)', () => {
    if (!menuHrefs) return skip();
    // Menyu bandi yoki ochiluvchi guruh boshi («/audit» ← «/audit/security»).
    const inMenu = (href: string) =>
      menuHrefs.has(href) ||
      [...menuHrefs].some((item) => item.startsWith(`${href}/`));
    const phantom = [...vocabularyHrefs].filter((h) => !inMenu(h)).sort();
    expect(phantom).toEqual([]);
  });

  it('menyudagi har bir sahifa lug‘atda bor', () => {
    if (!menuHrefs) return skip();
    // Audit ichki bo‘limlari «Nazorat jurnali» guruhi ostida — bittasi yetarli.
    const covered = (href: string) =>
      vocabularyHrefs.has(href) ||
      (href.startsWith('/audit/') && vocabularyHrefs.has('/audit'));
    const missing = [...menuHrefs].filter((h) => !covered(h)).sort();
    expect(missing).toEqual([]);
  });

  it('haydovchi lug‘ati uning menyusiga mos', () => {
    const driver = pagesForRole(UserRole.DRIVER).map((p) => p.href);
    expect(driver).toEqual(
      expect.arrayContaining(['/tasks', '/my-cash', '/my-work', '/my-account']),
    );
    // Menyuda yo‘q — aytilmasligi kerak. Eski shaxsiy sahifalar «Hisobim»
    // va «Natijalarim» ga birlashtirilgan — lug'atda qaytib kelmasin.
    for (const old of [
      '/my-reports',
      '/my-pay',
      '/my-penalties',
      '/my-stats',
    ]) {
      expect(driver).not.toContain(old);
    }
    // Yuvuvchi naqd yig‘maydi.
    expect(pagesForRole(UserRole.WASHER)).not.toContainEqual(
      expect.objectContaining({ href: '/my-cash' }),
    );
  });

  it('admin lug‘atida boshqaruv sahifalari bor', () => {
    const admin = pagesForRole(UserRole.COMPANY_ADMIN).map((p) => p.href);
    expect(admin).toEqual(
      expect.arrayContaining([
        '/users',
        '/services',
        '/payroll',
        '/audit',
        '/cash-handover',
      ]),
    );
  });

  it('menyu DTO chegarasiga sig‘adi (aks holda har savol 400 bilan rad etiladi)', () => {
    if (!menuHrefs) return skip();
    // Butun menyu — har qanday rol menyusining yuqori chegarasi.
    expect(menuHrefs.size).toBeLessThanOrEqual(ASSISTANT_PAGES_MAX);
    for (const role of Object.values(UserRole)) {
      expect(pagesForRole(role).length).toBeLessThanOrEqual(
        ASSISTANT_PAGES_MAX,
      );
    }
  });

  it('bir rol ichida sahifa nomlari takrorlanmaydi', () => {
    for (const role of Object.values(UserRole)) {
      const labels = pagesForRole(role).map((p) => p.label);
      expect(new Set(labels).size).toBe(labels.length);
    }
  });
});

function skip(): void {
  console.warn(
    'frontend/src/lib/role-access.ts topilmadi — tekshiruv o‘tkazildi',
  );
}

/** Sidebar menyusidagi barcha yo‘llar (`to: '/...'`). */
function readMenuHrefs(): Set<string> | null {
  let dir = __dirname;
  for (let i = 0; i < 8; i += 1) {
    const candidate = resolve(dir, 'frontend/src/lib/role-access.ts');
    if (existsSync(candidate)) {
      const source = readFileSync(candidate, 'utf8');
      const hrefs = new Set<string>();
      const re = /to:\s*'(\/[a-z0-9/-]*)'/g;
      let match: RegExpExecArray | null;
      while ((match = re.exec(source))) hrefs.add(match[1]);
      return hrefs;
    }
    dir = resolve(dir, '..');
  }
  return null;
}
