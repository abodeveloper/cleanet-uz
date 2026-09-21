import { readFileSync } from 'fs';
import { join } from 'path';
import { previousMonthOf } from './payroll-close.scheduler';

/**
 * Oylikni yopish eslatmasi / avtomatik yopish.
 *
 * Nega guard: bu yagona joy, u yerda tizim ODAMSIZ moliyaviy yozuv
 * yaratishi mumkin. Shartlardan birortasi jimgina yo'qolsa — masalan
 * «yopilganmi?» tekshiruvi yoki `claim` — oylik takroran yopilishga
 * urinardi yoki eslatma har soatda ketaverardi.
 */
describe('oylikni yopish skaneri', () => {
  const source = readFileSync(
    join(__dirname, 'payroll-close.scheduler.ts'),
    'utf8',
  );

  describe('previousMonthOf', () => {
    it('oldingi oyning boshi va OXIRGI kuni', () => {
      expect(previousMonthOf('2026-09-20')).toEqual({
        from: '2026-08-01',
        to: '2026-08-31',
        monthKey: '2026-08',
      });
    });

    it('yanvarda oldingi yilga o‘tadi', () => {
      expect(previousMonthOf('2026-01-03')).toEqual({
        from: '2025-12-01',
        to: '2025-12-31',
        monthKey: '2025-12',
      });
    });

    it('qisqa oy to‘g‘ri tugaydi (kabisa ham)', () => {
      expect(previousMonthOf('2026-03-01').to).toBe('2026-02-28');
      expect(previousMonthOf('2024-03-10').to).toBe('2024-02-29');
    });
  });

  it('avtomatik yopish DEFAULT yoqilgan — pulni harakatlantirmaydi', () => {
    const entity = readFileSync(
      join(__dirname, '../../entities/payroll-settings.entity.ts'),
      'utf8',
    );
    expect(entity).toContain(
      "@Column({ name: 'auto_close_enabled', type: 'boolean', default: true })",
    );
    // Sozlama qatori yo'q korxona ham entity defaultiga amal qilsin.
    expect(source).toContain('settings?.autoCloseEnabled ?? true');
  });

  it('yopadigan narsa yo‘q oyda jim, avtomatik yopish o‘tmasa eslatadi', () => {
    // Ish haqi yuritilmaydigan korxonaga har kuni ma'nosiz xabar ketmasin.
    expect(source).toContain('hasSomethingToClose');
    // Muvaffaqiyatsiz avtomatik yopishda jim qolish — oy yopilmay qolib
    // ketishi, shuning uchun eslatma zaxira bo'lib turadi.
    expect(source).toMatch(
      /if \(closed\) \{[\s\S]*?notifyClosed[\s\S]*?\}\s*[\s\S]*?if \(remind\) await this\.notifyCloseDue/,
    );
  });

  it('yopilgan oy qayta yopilmaydi va eslatma takrorlanmaydi', () => {
    expect(source).toContain('isMonthClosed');
    expect(source).toContain('`payrollClose:${period.monthKey}:${todayKey}`');
  });

  it('avtomatik yopish tenant kontekstida va «avtomatik» belgisi bilan', () => {
    // Kontekstsiz `requireCompanyId()` yiqilardi — skanerda so'rov yo'q.
    expect(source).toContain('TenantContext.run');
    // Oxirgi argument — xarajat izohidagi «avtomatik» belgisi.
    expect(source).toMatch(/payGroup,\s*\n\s*true,/);
  });

  it('har bir to‘lov guruhi ALOHIDA yopiladi', () => {
    // Oklad faqat oy chegarasida yopiladi — kunlik bilan bitta hujjatga
    // qo'shib bo'lmaydi.
    expect(source).toContain('PayGroup.MONTHLY');
    expect(source).toContain('PayGroup.DAILY');
    expect(source).toContain('PayGroup.WORK_ONLY');
  });
});
