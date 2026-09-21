import { readFileSync } from 'fs';
import { join } from 'path';
import { monthsToSeal, previousMonthOf } from './payroll-close.scheduler';

/**
 * Oylar AVTOMATIK muhrlanadi — qo'lda yopish yo'q.
 *
 * Nega guard: bu yagona joy, u yerda tizim ODAMSIZ moliyaviy yozuv
 * yaratadi. Oy tanlash qoidasi buzilsa oy yo ikki marta muhrlanishga
 * urinadi, yo umuman muhrlanmay qoladi — va buni hech kim sezmaydi,
 * chunki qo'lda yopish ekrani endi yo'q.
 */
describe('oylarni avtomatik muhrlash', () => {
  const source = readFileSync(
    join(__dirname, 'payroll-close.scheduler.ts'),
    'utf8',
  );
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');

  describe('previousMonthOf', () => {
    it('oldingi oyning boshi va OXIRGI kuni', () => {
      expect(previousMonthOf('2026-09-20')).toEqual({
        from: '2026-08-01',
        to: '2026-08-31',
        monthKey: '2026-08',
      });
    });

    it('yanvarda oldingi yilga o‘tadi, qisqa oy to‘g‘ri tugaydi', () => {
      expect(previousMonthOf('2026-01-03').monthKey).toBe('2025-12');
      expect(previousMonthOf('2024-03-10').to).toBe('2024-02-29');
    });
  });

  describe('monthsToSeal', () => {
    it('hech narsa muhrlanmagan — faqat o‘tgan oy', () => {
      expect(monthsToSeal(null, '2026-10-02').map((m) => m.monthKey)).toEqual([
        '2026-09',
      ]);
    });

    it('oxirgi muhrdan keyingi BARCHA tugagan oylar', () => {
      // Avgust muhrlangan, bugun 2-noyabr: sentabr va oktabr.
      expect(
        monthsToSeal('2026-08-31', '2026-11-02').map((m) => m.monthKey),
      ).toEqual(['2026-09', '2026-10']);
    });

    it('o‘tgan oy muhrlangan — hech narsa', () => {
      expect(monthsToSeal('2026-08-31', '2026-09-21')).toEqual([]);
    });

    it('joriy oy HECH QACHON muhrlanmaydi', () => {
      const keys = monthsToSeal('2026-07-31', '2026-09-30').map(
        (m) => m.monthKey,
      );
      expect(keys).not.toContain('2026-09');
    });

    it('eski yopish oy o‘rtasida tugagan — avval oyning QOLDIG‘I', () => {
      // 1–19 sentabr qo'lda yopilgan edi; 20–30 tashlab ketilsa o'sha
      // kunlarning asosiy haqi hech qachon muhrlanmasdi.
      const months = monthsToSeal('2026-09-19', '2026-10-05');
      expect(months[0]).toEqual({
        from: '2026-09-20',
        to: '2026-09-30',
        monthKey: '2026-09',
        partial: true,
      });
      expect(months).toHaveLength(1);
    });

    it('qoldiq joriy oyda bo‘lsa — kutadi', () => {
      expect(monthsToSeal('2026-09-19', '2026-09-21')).toEqual([]);
    });
  });

  it('qo‘lda yopish YO‘Q — sozlama ham, endpoint ham', () => {
    expect(source).not.toContain('autoCloseEnabled');
    expect(source).not.toContain('closeReminderEnabled');
    const controller = readFileSync(
      join(__dirname, 'payroll.controller.ts'),
      'utf8',
    );
    expect(controller).not.toContain("@Post('finalize')");
  });

  it('kassa kuni qulfi muhrlashni TO‘SMAYDI', () => {
    // «Kunlik yopish» SALARY ni sanamaydi; qulf tekshirilsa kassani har
    // kuni yopadigan korxonada oy hech qachon muhrlanmasdi.
    const finalize = service.slice(
      service.indexOf('  async finalize('),
      service.indexOf('let worker: User | null = null;'),
    );
    expect(finalize).not.toContain('periodLock.assertOpen');
  });

  it('muhrlash tenant kontekstida, guruhlab va «avtomatik» belgisi bilan', () => {
    expect(source).toContain('TenantContext.run');
    expect(source).toMatch(/payGroup,\s*\n\s*true,/);
    expect(source).toContain('PayGroup.MONTHLY');
    expect(source).toContain('PayGroup.DAILY');
    expect(source).toContain('PayGroup.WORK_ONLY');
    // Yopadigan narsa yo'q oyda jim.
    expect(source).toContain('hasSomethingToClose');
  });

  it('bekor qilish — faqat OXIRGI oy va BUTUNLAY', () => {
    const voidFn = service.slice(
      service.indexOf('  async voidPayroll('),
      service.indexOf('  private async voidOne('),
    );
    expect(voidFn).toContain("andWhere('p.period_to > :to'");
    expect(voidFn).toContain('periodFrom: payroll.periodFrom');
    expect(voidFn).toContain('this.voidOne(manager, target');
  });
});
