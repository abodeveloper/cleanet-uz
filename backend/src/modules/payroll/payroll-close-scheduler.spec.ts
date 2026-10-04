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
  const controller = readFileSync(
    join(__dirname, 'payroll.controller.ts'),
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
    expect(source).toMatch(/group,\s*\n\s*true,/);
    // Guruhlar ro'yxati YAGONA manbada: scheduler ham, ochiq oyna hisobi
    // ham shuni o'qiydi (ikki ro'yxat bo'lsa bir guruh chetda qolardi).
    expect(source).toContain('SEALED_PAY_GROUPS');
    expect(service).toContain('export const SEALED_PAY_GROUPS');
    expect(service).toContain('PayGroup.MONTHLY');
    expect(service).toContain('PayGroup.DAILY');
    expect(service).toContain('PayGroup.WORK_ONLY');
    // Yopadigan narsa yo'q oyda jim.
    expect(source).toContain('hasSomethingToClose');
  });

  /**
   * Har guruh O'Z tarixi bo'yicha muhrlanadi.
   *
   * Ilgari bitta `MAX(period_to)` olinardi va uch guruh bitta kalit
   * ostida yopilardi: bir guruh yiqilsa ertasi kuni `monthsToSeal`
   * allaqachon keyingi oydan boshlanar va o'sha guruhning oyi HECH QACHON
   * muhrlanmasdi — ayni paytda `resolveOpenPeriod` ham o'sha kunlarni
   * oynadan chiqarib yuborardi, ya'ni pul ikki hujjat orasidagi yoriqqa
   * tushardi.
   */
  it('oxirgi muhr sanasi GURUH bo‘yicha olinadi', () => {
    expect(source).toContain('lastSealedDayKey(companyId, payGroup)');
    // Scheduler endi payroll jadvalini o'zi so'ramaydi — qoida bitta joyda.
    expect(source).not.toContain('payrollRepo');
    expect(service).toContain('async lastSealedDayKey(');
    expect(service).toContain('collidingPayGroups(payGroup)');
  });

  it('claim kaliti guruhni ham o‘z ichiga oladi', () => {
    expect(source).toContain(
      '`payrollSeal:${payGroup}:${period.monthKey}:${todayKey}`',
    );
  });

  it('ochiq oyna ENG ORQADA qolgan guruh bo‘yicha ochiladi', () => {
    const fn = service.slice(
      service.indexOf('  private async resolveOpenPeriod('),
      service.indexOf("  /** `YYYY-MM-DD` ga kun qo'shadi"),
    );
    expect(fn).toContain('SEALED_PAY_GROUPS.map(');
    // MIN: eng erta boshlanish sanasi olinadi.
    expect(fn).toContain('(key < min ? key : min)');
  });

  it('tekshiruv ham, yopish ham BIR XIL guruh doirasida', () => {
    // Guruhsiz `preview` butun korxonani sanar va bo'sh guruh ham
    // «yopadigan narsa bor» bo'lib ko'rinardi — keyin `finalize` xato
    // bilan tugardi va log shovqinga aylanardi.
    expect(source).toMatch(
      /payrollService\.preview\(\s*period\.from,\s*period\.to,\s*undefined,\s*payGroup,?\s*\)/,
    );
  });

  it('varaqani bekor qilish YO‘Q — tuzatish mukofot/jarima bilan', () => {
    expect(service).not.toContain('async voidPayroll(');
    expect(service).not.toContain('voidOne(');
    expect(controller).not.toMatch(/@Post\(':id\/void'\)/);
  });
});
