import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Xodimga PUL BERISH — kassirning asosiy amali.
 *
 * Uch narsa yetishmasdi va uchalasi ham jimgina noto'g'ri ishlardi:
 *
 *  1. To'lov TURI serverda tekshirilmasdi — mobil ekran «Avans» ni
 *     odatiy qilib qo'ygani uchun kunlik xodimga ham avans yozilardi,
 *     holbuki uning qoldig'i ISHLAB TOPILGAN pul.
 *  2. Pulning chiqqani nazorat jurnaliga tushmasdi: tahrir va o'chirish
 *     yozilar, YARATISH esa yozilmasdi.
 *  3. Cho'ntak chiqimini qaytarish taqsimoti turni umuman ko'rmasdi —
 *     «Ish haqi» deb berilgan pul eng eski chiqimni «qaytarilgan»
 *     qilib qo'yar, ataylab yozilgan qaytarish esa qaytaradigan narsa
 *     topmasdi.
 */
describe('xodimga to‘lov — tur, audit va qaytarish taqsimoti', () => {
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');
  const reimburse = readFileSync(
    join(__dirname, '..', 'expenses', 'expense-reimbursement.service.ts'),
    'utf8',
  );

  it('avans faqat OKLAD (oylik) xodimda qabul qilinadi', () => {
    expect(service).toContain('private async assertPaymentTypeAllowed(');
    const fn = service.slice(
      service.indexOf('  private async assertPaymentTypeAllowed('),
      service.indexOf('  async recordPayment('),
    );
    expect(fn).toContain('PayrollPaymentType.ADVANCE');
    expect(fn).toContain('WageType.MONTHLY');
    expect(fn).toContain('BadRequestException');
  });

  it('tekshiruv yaratishda ham, TAHRIRDA ham ishlaydi', () => {
    const record = service.slice(
      service.indexOf('  async recordPayment('),
      service.indexOf('  private async assertPaymentNotLinkedToAdjustment('),
    );
    expect(record).toContain('assertPaymentTypeAllowed(worker, dto.type)');
    const update = service.slice(
      service.indexOf('  async updatePayment('),
      service.indexOf('  async deletePayment('),
    );
    expect(update).toContain('assertPaymentTypeAllowed(target, dto.type)');
  });

  it('pul berish nazorat jurnaliga tushadi', () => {
    const record = service.slice(
      service.indexOf('  async recordPayment('),
      service.indexOf('  private async assertPaymentNotLinkedToAdjustment('),
    );
    expect(record).toContain('FinancialAuditEntityType.EMPLOYEE_PAYMENT');
    expect(record).toContain('FinancialAuditAction.CREATE');
  });

  it('qaytarish taqsimoti to‘lov TURINI hisobga oladi', () => {
    expect(reimburse).toContain('PayrollPaymentType.REIMBURSEMENT');
    // Ataylab «qaytarish» deb yozilganlari BIRINCHI.
    const idx = reimburse.indexOf(
      'rows.filter((p) => p.type === PayrollPaymentType.REIMBURSEMENT)',
    );
    const rest = reimburse.indexOf(
      'rows.filter((p) => p.type !== PayrollPaymentType.REIMBURSEMENT)',
    );
    expect(idx).toBeGreaterThan(-1);
    expect(idx).toBeLessThan(rest);
  });
});

/**
 * Oylikchiga «Oylik» deb to'lov kuni beriladigan summadan KO'P berilsa —
 * ortig'i AVANS. 5-oktabrda qoldiqda sentabr okladi VA 1–5 oktabr ulushi
 * bor; hammasi «Oylik» bo'lib yozilsa joriy oyning kunlari yashirin avans
 * bo'lib ketardi.
 */
describe('oylikdan ortig‘i — avans', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { splitSalaryPayment } = require('./payroll-math');
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');

  it('ortig‘i avansga ajraladi, yaxlitlash esa ajralmaydi', () => {
    expect(splitSalaryPayment(820_914, 498_333)).toEqual({
      salary: 498_333,
      advance: 322_581,
    });
    expect(splitSalaryPayment(400_000, 498_333)).toEqual({
      salary: 400_000,
      advance: 0,
    });
    // Taklif butun so'mda — 0,4 so'm farq avans emas.
    expect(splitSalaryPayment(498_333, 498_332.6)).toEqual({
      salary: 498_333,
      advance: 0,
    });
    // To'lov kunidan oldin — oylik uchun hech narsa qolmagan.
    expect(splitSalaryPayment(100_000, 0)).toEqual({
      salary: 0,
      advance: 100_000,
    });
  });

  it('bo‘linish SERVERDA — recordPayment chaqiradi', () => {
    const record = service.slice(
      service.indexOf('  async recordPayment('),
      service.indexOf('  private async savePaymentRecord('),
    );
    expect(record).toContain('salariedPayoutDue(');
    expect(record).toContain('splitSalaryPayment(');
    expect(record).toContain('PayrollPaymentType.ADVANCE');
    // Ekran taklifi ham shu summadan (`payout.due`).
    expect(service).toMatch(/due: due\?\.due \?\? null/);
  });
});

describe('ishdan ketgan xodim — yakuniy hisob', () => {
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');

  it('avans rad etiladi (ushlab qoladigan oylik yo‘q)', () => {
    const fn = service.slice(
      service.indexOf('  private async assertPaymentTypeAllowed('),
      service.indexOf('  async recordPayment('),
    );
    expect(fn).toContain('leftOnOf(await this.employmentSpansOf(worker))');
  });

  it('butun qoldiq hozir beriladi va avansga BO‘LINMAYDI', () => {
    const due = service.slice(
      service.indexOf('  private async salariedPayoutDue('),
    );
    expect(due.slice(0, 2500)).toContain('final: true');
    expect(service).toContain('if (due && !due.final)');
  });
});

describe('qaytarish summasi — taqsimot tartibida', () => {
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');
  const expenses = readFileSync(
    join(__dirname, '..', 'expenses', 'expenses.service.ts'),
    'utf8',
  );

  it('ikkala joy ham spent_at, created_at tartibida yig‘adi', () => {
    // Faqat qatorning o'z qoldig'i berilsa pul undan OLDINGI xarajatga
    // tushardi va bosilgan qator «kutilmoqda» bo'lib qolardi.
    expect(expenses).toContain(
      '(x.spent_at, x.created_at) <= (e.spent_at, e.created_at)',
    );
    expect(service).toContain('reimburseToCloseById');
  });
});
