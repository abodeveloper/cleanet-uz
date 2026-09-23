import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Hisob sahifasi VAQT O'TGANI SARI sekinlashmasin.
 *
 * `computeEmployeePay` bitta chaqiruvda o'nlab so'rov yuboradi (xodimlar,
 * rejalar, tarif tarixi, ish yozuvlari, buyurtmalar…). Ko'chirma esa uni
 * HAR MUHRLANGAN VARAQA uchun qaytadan chaqirardi:
 *
 *  - bir oy UCHTA hujjat bilan muhrlanadi (oylik / kunlik / faqat ish),
 *    lekin ularning [from, to] oralig'i AYNAN bir xil — ya'ni bitta oy
 *    uch marta qaytadan hisoblanardi;
 *  - har chaqiruv korxona yukini (sozlama, xodimlar, rejalar, tariflar)
 *    yana o'qirdi;
 *  - xodim ro'yxati filtrlanganda bir xil `users` so'rovi IKKI MARTA
 *    yuborilardi.
 *
 * «Hammasi» davrida bu 12 oy × 3 guruh = 36 to'liq qayta hisob edi.
 */
describe('hisob narxi — takroriy yuk', () => {
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');

  it('muhrlangan oylar DAVR bo‘yicha guruhlanadi, varaqa bo‘yicha emas', () => {
    const fn = service.slice(
      service.indexOf('  private async earningEventsFor('),
      service.indexOf('  private earningEvents('),
    );
    expect(fn).toContain('const byPeriod = new Map<');
    // Eski shakl: har varaqa uchun alohida hisob.
    expect(fn).not.toContain('const byPayroll = new Map<');
  });

  it('korxona yuki BIR MARTA o‘qiladi va uzatiladi', () => {
    expect(service).toContain('private async loadPayContext(');
    expect(service).toContain('interface PayComputeContext');
    const fn = service.slice(
      service.indexOf('  private async earningEventsFor('),
      service.indexOf('  private earningEvents('),
    );
    expect(fn).toContain('await this.loadPayContext(');
    expect(fn).toContain('ctx: ctx ?? undefined');
  });

  it('xodimlar ro‘yxati ikki marta so‘ralmaydi', () => {
    const fn = service.slice(
      service.indexOf('  private async computeEmployeePay('),
      service.indexOf('  private async applyRewashPenalties('),
    );
    // Ilgari: `users` uchun bir marta, `allUsers` uchun yana bir marta.
    expect(fn.match(/this\.userRepo\.find\(/g) ?? []).toHaveLength(0);
    expect(fn).toContain('ctx.allUsers');
  });

  it('«Bugun to‘lanadi» davr ajratmasi ham yukni ulashadi', () => {
    const fn = service.slice(
      service.indexOf('  private async withPayoutPeriodSplit<'),
      service.indexOf('  /** Bitta xodim hisobi tafsiloti'),
    );
    expect(fn).toContain('loadPayContext');
    expect(fn).toContain('ctx: ctx ?? undefined');
  });
});
