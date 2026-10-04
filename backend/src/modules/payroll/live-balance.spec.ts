import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Xodim hisobi JONLI: qoldiq yopilgan davrlar bilan birga hali
 * YOPILMAGAN oraliqni ham o'z ichiga oladi.
 *
 * Nega guard kerak: ilgari qoldiq faqat `payroll_entries` (FINALIZED) dan
 * yig'ilar, jarima esa hodisa kunida darhol ayirilardi — minus bugun,
 * plyus oy oxirida. Kunlik ishlab kunlik oladigan xodimda bu ochiq
 * yolg'on berardi: bugun ishladi-yu qoldiq 0, jarima olgan bo'lsa MANFIY
 * chiqib «xodim qarzdor» deb turardi.
 *
 * Shox jimgina yo'qolsa xato QAYTADI va uni faqat kassir sezadi — pul
 * berayotganda. Shuning uchun hisob manbasi matn bo'yicha tekshiriladi.
 */
describe('xodim hisobi — jonli qoldiq', () => {
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');
  const math = readFileSync(join(__dirname, 'payroll-math.ts'), 'utf8');

  it('qoldiq formulasi pending ni biladi', () => {
    expect(math).toContain('pending?: number');
    expect(math).toContain('input.pending ?? 0');
  });

  it('yopilmagan oyna yopilgan DAVR ertasidan boshlanadi', () => {
    expect(service).toContain('private async resolveOpenPeriod');
    // Yakka yopish kalendar oralig'ini band qilmaydi — faqat PERIOD.
    expect(service).toContain('scope: PayrollScope.PERIOD');
  });

  it('pending to‘lanmagan haqdan hisoblanadi (includePaid = false)', () => {
    const fn = service.slice(
      service.indexOf('private async pendingByWorker'),
      service.indexOf('async getAccounts()'),
    );
    expect(fn).toMatch(
      /this\.computeEmployeePay\(open\.from, open\.to, false\b/,
    );
  });

  it('HAR IKKALA hisob chaqiruvi pending uzatadi', () => {
    const calls = service.match(/computeAccountBalance\(\{[\s\S]*?\}\)/g) ?? [];
    expect(calls.length).toBeGreaterThanOrEqual(2);
    for (const call of calls) {
      expect(call).toContain('pending');
    }
  });

  it('mukofot YAGONA yo‘ldan — `pending_bonus` qaytib kelmagan', () => {
    // Ikkinchi mukofot yo'li edi: `payroll_adjustments` qoldiqqa darhol
    // tushadi, `pending_bonus` esa yopishni kutardi. Bir xil ma'noli ikki
    // yo'l, ikki xil xatti-harakat — va birorta ekranda ko'rsatilmagan.
    expect(service).not.toContain('pendingBonus');
    const entity = readFileSync(
      join(__dirname, '../../entities/compensation-plan.entity.ts'),
      'utf8',
    );
    expect(entity).not.toContain('pending_bonus');
  });

  it('asosiy maosh faqat xodimning ISH DAVRI ichida hisoblanadi', () => {
    // Aks holda yangi ulangan korxonaga o'tgan oy uchun to'liq oklad
    // yozilardi — tizimda bo'lmagan oy puli. Chegaralar ish davridan
    // (`employment_periods`, batafsil: `employment-period.spec.ts`).
    expect(service).toContain('const spans = this.spansOf(u, ctx.employment);');
    expect(service).toContain('isEmployedOn(spans, key)');
  });

  it('ro‘yxat ham, tafsilot ham pending qaytaradi', () => {
    expect(service).toContain('pending: pending.toFixed(2)');
    // Tafsilot ro'yxat bilan BIR XIL oynadan olsin.
    const detail = service.slice(
      service.indexOf('  async getAccount(workerId: string)'),
      service.indexOf('  async getSettings('),
    );
    expect(detail).toContain('await this.resolveOpenPeriod(companyId)');
    // Hisob va ko'chirma BITTA manbadan — qoldiqlar ajralib ketmasin.
    expect(detail).toContain(
      'return (await this.loadAccountCore(workerId)).view;',
    );
  });
});
