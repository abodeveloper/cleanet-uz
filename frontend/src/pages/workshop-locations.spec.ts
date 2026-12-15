import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { uzLatn } from '@/i18n/locales/uz-latn';
import { uzCyrl } from '@/i18n/locales/uz-cyrl';
import { ru } from '@/i18n/locales/ru';
import { en } from '@/i18n/locales/en';
import { canAccessRoute, getNavItems } from '@/lib/role-access';

/**
 * Drift-guard: YUVISH / QADOQLASH — alohida bo‘limlar.
 *
 * Har bo‘limda Ishlar ↔ Sexda/Javonda. Rol aralashmasin: yuvuvchi faqat yuvish,
 * qadoqlovchi faqat qadoqlash (rahbar ikkinchi ishni qo‘shmagan bo‘lsa). Eski «Sex» aralashmasi menyuda yo‘q.
 */
describe('sex bo‘limlari — yuvish / qadoqlash', () => {
  const codeOf = (path: string) =>
    readFileSync(path, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');

  const webPage = codeOf(join(__dirname, 'WorkshopLocationsPage.tsx'));
  const webLoc = codeOf(
    join(__dirname, 'workshop/WorkshopLocationsPanel.tsx'),
  );
  const mobile = codeOf(
    join(
      __dirname,
      '../../../mobile/src/features/orders/WorkshopLocationsScreen.tsx',
    ),
  );
  const roleAccess = codeOf(join(__dirname, '../lib/role-access.ts'));

  it('web: zaxira sarlavha tugmasi, ishlar asosiy', () => {
    expect(webPage).toContain('view.stock.');
    expect(webPage).toContain('WorkshopLocationsPanel');
    // Xodim bu sahifada ishlamaydi — o'z bo'limi sahifasiga o'tadi (2026-12-15).
    expect(webPage).toContain('WorkshopLineRedirect');
    // Ikkinchi to‘liq segment qatori yo‘q — kunlik ish navbatda.
    expect(webPage).not.toContain('segmentTabsShell');
  });

  it('web: menejer faqat jamoa doskasi — o‘zi uchun «Ishlar» yo‘q', () => {
    // Menejer sexda ishlamaydi, faqat nazorat qiladi (foydalanuvchi qarori).
    expect(webPage).toContain('OperationsWorkshopPage');
    expect(webPage).toContain('view.board');
    expect(webPage).not.toContain('canDoFieldLabor');
    expect(webPage).not.toContain('"manager"');
  });

  it('web joylar: yuvishda drying+intake, qadoqlashda javon', () => {
    expect(webLoc).toContain('WASH_SECTIONS');
    expect(webLoc).toContain('PACK_SECTIONS');
    expect(webLoc).toContain('drying');
    expect(webLoc).toContain('packaging_rack');
    expect(webLoc).toContain('intake');
  });

  it('mobil: zaxira sarlavha tugmasi', () => {
    expect(mobile).toContain('view.stock.');
    expect(mobile).toContain('view.work');
    expect(mobile).toContain('WASH_SECTIONS');
    expect(mobile).toContain('PACK_SECTIONS');
    expect(mobile).toContain('ScreenHeader');
  });

  it('menyuda Sex aralashmasi yo‘q — Yuvish/Qadoqlash alohida', () => {
    expect(roleAccess).toContain("'/workshop/wash'");
    expect(roleAccess).toContain("'/workshop/pack'");
    expect(roleAccess).toContain('nav.workshopWash');
    expect(roleAccess).toContain('nav.workshopPack');
    expect(roleAccess).not.toContain('nav.operationsWorkshop');
  });

  it('yuvuvchi faqat yuvish, qadoqlovchi faqat qadoqlash — rahbar ikkinchi ishni qo‘shmagan bo‘lsa', () => {
    const paths = (role: 'washer' | 'packager', extra?: ('wash' | 'pack')[]) =>
      (['wash', 'pack'] as const).filter((d) => {
        const open = canAccessRoute(role, `/workshop/${d}`, undefined, undefined, extra);
        const inMenu = getNavItems(role, undefined, undefined, { workshopExtraJobs: extra }).some(
          (i) => 'to' in i && i.to === `/workshop/${d}`,
        );
        expect(inMenu).toBe(open);
        return open;
      });
    expect(paths('washer')).toEqual(['wash']);
    expect(paths('packager')).toEqual(['pack']);
    expect(paths('washer', ['pack'])).toEqual(['wash', 'pack']);
    expect(paths('packager', ['wash'])).toEqual(['wash', 'pack']);
    expect(canAccessRoute('manager', '/workshop/lines')).toBe(false);
    expect(canAccessRoute('company_admin', '/workshop/lines')).toBe(true);
    const inMenu = (role: 'manager' | 'company_admin') => getNavItems(role).some((i) => 'to' in i && i.to === '/workshop/lines');
    expect(inMenu('company_admin')).toBe(true);
    expect(inMenu('manager')).toBe(false);
  });
});

describe('xodim menyusi — bo‘lim bo‘yicha (egasi, 2026-12-15)', () => {
  const workshopLines = [
    { id: 'rotor', name: 'Rotor', count: 1 },
    { id: 'none', name: null, count: 2 },
  ];
  const items = (role: 'washer' | 'packager' | 'company_admin', lines?: typeof workshopLines) =>
    getNavItems(role, undefined, undefined, { workshopLines: lines, workshopExtraJobs: ['wash', 'pack'], itemWorks: true });

  it('Yuvish / Qadoqlash / Qo‘shimcha ishlar o‘rnida — bo‘limlar', () => {
    const nav = items('washer', workshopLines).flatMap((i) => ('to' in i && i.to.startsWith('/workshop') ? [i] : []));
    expect(nav.map((i) => [i.to, i.label, i.count])).toEqual([
      ['/workshop/line/rotor', 'Rotor', 1],
      ['/workshop/line/none', undefined, 2],
    ]);
    expect(nav[1]!.labelKey).toBe('operations.workshop.lineNone');
  });

  it('bayroq uzatilmasa (mobil) eski bandlar qoladi', () => {
    const nav = items('packager').flatMap((i) => ('to' in i ? [i.to] : []));
    expect(nav).toEqual(expect.arrayContaining(['/workshop/wash', '/workshop/pack', '/workshop/works']));
  });

  it('bo‘lim ish sahifasi faqat xodimga ochiq', () => {
    expect(canAccessRoute('washer', '/workshop/line/rotor')).toBe(true);
    expect(canAccessRoute('packager', '/workshop/line/rotor')).toBe(true);
    expect(canAccessRoute('company_admin', '/workshop/line/rotor')).toBe(false);
    expect(canAccessRoute('washer', '/workshop/lines')).toBe(false);
  });
});

describe('sex bo‘limlari matni — ROLSIZ', () => {
  const locales = [
    { name: 'uz-latn', dict: uzLatn, roles: /qadoqlovchi|yuvuvchi/i },
    { name: 'uz-cyrl', dict: uzCyrl, roles: /қадоқловчи|ювувчи/i },
    { name: 'ru', dict: ru, roles: /упаковщик|мойщик/i },
    { name: 'en', dict: en, roles: /packager|washer/i },
  ];

  for (const { name, dict, roles } of locales) {
    it(`${name}: workshopLocations matnida rol yo‘q`, () => {
      const block = JSON.stringify(dict.tasks.workshopLocations);
      expect(block).not.toMatch(roles);
    });
  }

  it('to‘rtala tilda kalitlar bor', () => {
    for (const dict of [uzLatn, uzCyrl, ru, en]) {
      const wl = dict.tasks.workshopLocations;
      expect(wl.title.wash).toBeTruthy();
      expect(wl.title.pack).toBeTruthy();
      expect(wl.departmentHint.wash).toBeTruthy();
      expect(wl.departmentHint.pack).toBeTruthy();
      expect(wl.view.work).toBeTruthy();
      expect(wl.view.board).toBeTruthy();
      expect(wl.view.stock.wash).toBeTruthy();
      expect(wl.view.stock.pack).toBeTruthy();
      expect(dict.nav.workshopWash).toBeTruthy();
      expect(dict.nav.workshopPack).toBeTruthy();
    }
  });
});
