import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { roleColumns, roleTabs, rowProblems } from './role-view';

describe('Xodimlar — rol bo\'limlari', () => {
  it('«Hammasi» doim birinchi, faqat bor rollar, tartib qat\'iy', () => {
    const tabs = roleTabs({ washer: 4, driver: 3, company_admin: 1 }, '');
    expect(tabs.map((t) => t.role)).toEqual(['', 'driver', 'workshop', 'company_admin']);
    expect(tabs[0].count).toBe(8);
  });

  it('yuvuvchi va qadoqlovchi — bitta «Tsex xodimi» chipi', () => {
    const tabs = roleTabs({ washer: 4, packager: 2 }, '');
    expect(tabs).toEqual([
      { role: '', count: 6 },
      { role: 'workshop', count: 6 },
    ]);
  });

  it('tanlangan rol soni 0 bo\'lsa ham chip qoladi', () => {
    const tabs = roleTabs({ packager: 2 }, 'driver');
    expect(tabs.map((t) => t.role)).toContain('driver');
  });

  it('chiplar xodim soniga qarab YASHIRILMAYDI (bitta xodimda ham)', () => {
    expect(roleTabs({ washer: 1 }, '')).toHaveLength(2);
  });

  it('«Hammasi» da qo\'shimcha ustun yo\'q', () => {
    expect(roleColumns('', { attendance: true, location: true })).toEqual([]);
  });

  it('davomat o\'chiq bo\'lsa jadval va joy ustuni yo\'q', () => {
    expect(roleColumns('driver', { attendance: false, location: true })).toEqual([
      'vehicle',
      'payStructure',
    ]);
    expect(roleColumns('driver', { attendance: true, location: true })).toContain('location');
  });

  it('ish haqi ogohlantirishi ustunda bo\'lsa takrorlanmaydi', () => {
    expect(rowProblems({ payPlanMissing: true }, [])).toEqual(['payPlanMissing']);
    expect(rowProblems({ payPlanMissing: true }, ['payStructure'])).toEqual([]);
  });

  it('sahifada rol dropdown\'i qaytmagan — chiplar uning o\'rnida', () => {
    const src = readFileSync(join(__dirname, '../../pages/UsersPage.tsx'), 'utf8');
    expect(src).not.toMatch(/key:\s*'role'/);
    expect(src).toMatch(/roleTabs\(/);
  });
});
