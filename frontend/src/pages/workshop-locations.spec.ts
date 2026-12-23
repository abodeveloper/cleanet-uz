import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { uzLatn } from '@/i18n/locales/uz-latn';
import { uzCyrl } from '@/i18n/locales/uz-cyrl';
import { ru } from '@/i18n/locales/ru';
import { en } from '@/i18n/locales/en';
import { canAccessRoute, getNavItems, isNavItemActive } from '@/lib/role-access';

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

  const webPage = codeOf(join(__dirname, 'WorkshopLinePage.tsx'));
  const webPlaces = codeOf(join(__dirname, 'WorkshopPlacesPage.tsx'));
  const mobile = codeOf(
    join(
      __dirname,
      '../../../mobile/src/features/orders/WorkshopLocationsScreen.tsx',
    ),
  );
  const roleAccess = codeOf(join(__dirname, '../lib/role-access.ts'));

  it('web: joylar sarlavha tugmasi, ish asosiy', () => {
    expect(webPage).toContain('/workshop/places');
    // Eski havola (`?view=locations`) yangi sahifaga olib boradi.
    expect(webPage).toContain("=== 'locations'");
  });

  it('web: ofis bo‘lim sahifasida kuzatadi, tayinlash faqat rahbarda', () => {
    // Menejer sexda ishlamaydi, faqat nazorat qiladi (foydalanuvchi qarori).
    expect(webPage).toContain('OfficeBoard');
    const line = (file: string) => codeOf(join(__dirname, 'workshop/line', file));
    expect(line('ItemChip.tsx')).toContain("=== 'company_admin'");
    expect(line('OfficeBoard.tsx')).not.toContain('QueueItemCard');
  });

  it('xodim navbatida TO‘LIQ karta, rahbarda jamoa doskasi (egasi qaytartirgan, 2026-12-15)', () => {
    const line = (file: string) => codeOf(join(__dirname, 'workshop/line', file));
    expect(line('WorkerQueue.tsx')).toContain('<QueueItemCard');
    expect(line('OfficeBoard.tsx')).toContain('<WorkerCard');
    expect(line('ItemChip.tsx')).toContain('ItemPhysicalLocationInline');
    expect(line('ItemChip.tsx')).toContain('durationMinutes');
  });

  it('web joylar: bitta sahifada qabul, quritish, javon va ombor (2026-12-23)', () => {
    expect(webPlaces).toContain("['intake', 'drying', 'rack', 'warehouse']");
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
        const inMenu = getNavItems(role, undefined, undefined, { workshopJobs: extra }).some(
          (i) => 'to' in i && i.to === `/workshop/${d}`,
        );
        expect(inMenu).toBe(open);
        return open;
      });
    expect(paths('washer')).toEqual(['wash']);
    expect(paths('packager')).toEqual(['pack']);
    expect(paths('washer', ['wash', 'pack'])).toEqual(['wash', 'pack']);
    expect(paths('packager', ['pack', 'wash'])).toEqual(['wash', 'pack']);
    // Faqat dazmollaydi: yuvish ham, qadoqlash ham yopiq, o‘z ishi ochiq.
    expect(paths('packager', [])).toEqual([]);
    expect(canAccessRoute('packager', '/workshop/line/soft/work%3Adazmol', undefined, undefined, [])).toBe(true);
    expect(canAccessRoute('manager', '/workshop/lines')).toBe(false);
    expect(canAccessRoute('company_admin', '/workshop/lines')).toBe(true);
    const inMenu = (role: 'manager' | 'company_admin') => getNavItems(role).some((i) => 'to' in i && i.to === '/workshop/lines');
    expect(inMenu('company_admin')).toBe(true);
    expect(inMenu('manager')).toBe(false);
  });
});

describe('bo‘lim menyusi — Asosiy, Yuvish, Qadoqlash alohida (egasi, 2026-12-15)', () => {
  const step = (key: string, kind: 'wash' | 'pack' | 'work', name: string | null = null) => ({ key, kind, name, waiting: 1, active: 1 });
  const rotor = { id: 'rotor', name: 'Rotor', count: 4, steps: [step('wash', 'wash'), step('pack', 'pack')] };
  const nozik = { id: 'nozik', name: 'Nozik', count: 6, steps: [step('wash', 'wash'), step('work:dazmol', 'work', 'Dazmol'), step('pack', 'pack')] };
  type Item = { to: string; label?: string; children?: Item[]; mobileItem?: Item };
  const nav = (role: 'washer' | 'packager' | 'company_admin', workshopLines?: (typeof rotor)[]) =>
    getNavItems(role, undefined, undefined, { workshopLines, workshopJobs: ['wash', 'pack'], itemWorks: true }) as unknown as Item[];
  const office = (lines: (typeof rotor)[]) =>
    (nav('company_admin', lines) as unknown as { labelKey: string; children: Item[] }[]).find((i) => i.labelKey === 'nav.operations')!.children;

  it('ofisda har bo‘lim uch sahifa; dazmol menyuda yo‘q — u bitta buyum turining ishi', () => {
    const lines = office([rotor, nozik]).filter((i) => i.children);
    expect(lines.map((l) => [l.label, l.children!.map((c) => c.to)])).toEqual([
      ['Rotor', ['/workshop/line/rotor', '/workshop/line/rotor/wash', '/workshop/line/rotor/pack']],
      ['Nozik', ['/workshop/line/nozik', '/workshop/line/nozik/wash', '/workshop/line/nozik/pack']],
    ]);
  });

  it('«Umumiy» — «Sex» ning birinchi bandi, faqat ofisga', () => {
    expect(office([rotor, nozik])[0]).toMatchObject({ to: '/workshop/overview', badgeKey: 'workshopSignals' });
    expect(canAccessRoute('operator', '/workshop/overview')).toBe(true);
    expect(canAccessRoute('washer', '/workshop/overview')).toBe(false);
    expect(canAccessRoute('driver', '/workshop/overview')).toBe(false);
  });

  it('«Buyumlar» va «Joylar» — ofis va tsex xodimiga, faqat webda', () => {
    const both = ['/workshop/items', '/workshop/places'];
    expect(office([rotor]).slice(1, 3).map((i) => i.to)).toEqual(both);
    for (const role of ['company_admin', 'manager', 'operator', 'washer', 'packager'] as const)
      for (const to of [...both, '/workshop/items/42']) expect(canAccessRoute(role, to)).toBe(true);
    for (const role of ['driver', 'cashier', 'on_site_washer'] as const)
      expect(canAccessRoute(role, '/workshop/items')).toBe(false);
    // To'liq sahifa (narx, telefon) xodimga ochilmaydi.
    expect(canAccessRoute('washer', '/orders/1/items/2')).toBe(false);
    const group = (lines?: (typeof rotor)[]) =>
      (nav('washer', lines) as unknown as { labelKey?: string; children?: Item[] }[]).find((i) =>
        i.children?.some((c) => c.to === '/workshop/items'),
      );
    expect(group([rotor])?.labelKey).toBe('nav.operations');
    // Bo'limsiz korxonada xodimning o'z ishlari ham «Tsex» — ikkitasi bir xil bo'lmasin.
    expect(group([{ ...rotor, id: 'all' }])?.labelKey).toBe('nav.workshopWhole');
    expect(group()).toBeUndefined();
  });

  it('«Asosiy» ichki sahifada yonib turmaydi', () => {
    const [main] = office([rotor]).find((i) => i.children)!.children as unknown as [{ to: string; excludeActivePaths: string[] }];
    expect(isNavItemActive(main.to, '/workshop/line/rotor', main.excludeActivePaths)).toBe(true);
    expect(isNavItemActive(main.to, '/workshop/line/rotor/wash', main.excludeActivePaths)).toBe(false);
  });

  it('bo‘limsiz korxonada sahifalar «Sex» ichida to‘g‘ridan turadi', () => {
    const paths = office([{ ...rotor, id: 'all', name: null as unknown as string }]).map((i) => i.to);
    expect(paths).toEqual(expect.arrayContaining(['/workshop/line/all', '/workshop/line/all/wash', '/workshop/line/all/pack']));
  });

  it('xodim: har bo‘limda «Asosiy» birinchi, ishi ko‘p bo‘lsa «Qo‘limda»; telefonda bitta band (egasi, 2026-12-23)', () => {
    const washOnly = { ...rotor, steps: [step('wash', 'wash')] };
    const groups = (lines: (typeof rotor)[]) =>
      nav('washer', lines)
        .filter((i) => i.mobileItem)
        .map((g) => [g.label, g.mobileItem?.to, g.children!.map((c) => c.to.replace(/^\/workshop\/line\//, ''))]);
    expect(groups([washOnly])).toEqual([['Rotor', '/workshop/line/rotor', ['rotor', 'rotor/wash']]]);
    expect(groups([rotor, nozik])).toEqual([
      ['Rotor', '/workshop/line/rotor', ['rotor', 'rotor/hand', 'rotor/wash', 'rotor/pack']],
      ['Nozik', '/workshop/line/nozik', ['nozik', 'nozik/hand', 'nozik/wash', 'nozik/work%3Adazmol', 'nozik/pack']],
    ]);
    // «Asosiy» ichki sahifada yonmaydi, «Bo'lim haqida» esa uning ichida.
    const main = nav('washer', [rotor]).find((i) => i.mobileItem)!.children![0] as Item & { excludeActivePaths: string[] };
    const active = (path: string) => isNavItemActive(main.to, `/workshop/line/rotor${path}`, main.excludeActivePaths);
    expect([active(''), active('/about'), active('/hand'), active('/wash')]).toEqual([true, true, false, false]);
    // Ofis ishlamaydi.
    expect(JSON.stringify(office([rotor]))).not.toContain('/hand');
  });

  it('bayroq uzatilmasa (mobil) eski bandlar qoladi', () => {
    expect(nav('packager').map((i) => i.to)).toEqual(expect.arrayContaining(['/workshop/wash', '/workshop/pack', '/workshop/works']));
  });

  it('bo‘lim sahifasi sex xodimi va ofisga ochiq', () => {
    for (const role of ['washer', 'packager', 'company_admin', 'manager', 'operator'] as const)
      expect(canAccessRoute(role, '/workshop/line/rotor')).toBe(true);
    for (const role of ['driver', 'cashier', 'on_site_washer'] as const)
      expect(canAccessRoute(role, '/workshop/line/rotor')).toBe(false);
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
