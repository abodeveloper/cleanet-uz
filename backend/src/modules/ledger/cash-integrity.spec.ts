import { readFileSync } from 'fs';
import { join } from 'path';
import { MoneyPlaceKind, UserRole } from '../../common/enums';
import { isCashierHeld, isCashReceiver } from './money-place-rules';
import { moneyTransferRecipients } from './money-transfer-notification';

/**
 * Kassa yaxlitligi — audit natijasida tuzatilgan teshiklar qaytib kelmasin.
 * Har blok qaysi holat buzilganini aytadi; mantiq `ledger.int.spec.ts` da
 * haqiqiy bazada ham sinaladi.
 */
const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');
const admin = { userId: 'a', role: UserRole.COMPANY_ADMIN };
const cashier = { userId: 'c', role: UserRole.CASHIER };
const main = { kind: MoneyPlaceKind.CASH_DRAWER, userId: null };
const own = { kind: MoneyPlaceKind.OWNER_CASH, userId: 'a' };

describe('Yopilgan kassa kuniga orqa sana bilan yozuv', () => {
  const ledger = read('ledger.service.ts');

  it('daftar sanoqdan oldingi naqd yozuvni rad etadi (barcha yo‘llar uchun BITTA joy)', () => {
    expect(ledger).toContain('async assertCashDayOpen(');
    expect(ledger).toContain("'r.closed_at >= :at'");
    // Faqat yopishning o'zi, boshlang'ich qoldiq va ataylab ruxsat berilgan yozuv.
    expect(ledger).toContain('!opts?.allowClosedDay &&');
    expect(ledger).toContain('posting.refType !== LedgerRefType.CASH_CLOSE');
    expect(ledger).toContain('posting.refType !== LedgerRefType.MONEY_PLACE');
  });

  it('qayta qurish tarixni tiklaydi — ruxsat bilan', () => {
    expect(ledger).toMatch(/cashPlaceHint:[\s\S]{0,200}allowClosedDay: true/);
  });

  it('«kassadan berilishi kutilmoqda» chiqim AYIRILMAYDI — pul hali berilmagan, kun yopilmaydi', () => {
    // kassa-model.md, 2-qoida: pulni ushlab turgan odam yozsa chiqim darhol
    // o'tadi; boshqa yozsa — beruvchi «Pul berildi» deguncha kassada.
    const close = read('../reports/cash-close.service.ts');
    expect(close).not.toContain('pendingCashOut');
    expect(close).toContain('const netCashExpected = opening + openingToday + rows.reduce((s, r) => s + r.net, 0);');
    expect(close).toContain('cashAckCount(manager, companyId, place.id, input.date)');
    const exp = read('../expenses/expenses.service.ts');
    // Kutayotgan chiqim ham yopilgan kunga yozilmaydi.
    expect(exp).toContain('await this.assertPendingCashDayOpen(manager, expense);');
  });

  it('tahrir/o‘chirishda teskari yozuv yozuvning O‘Z kuniga (bugungi kassada «manfiy chiqim» yo‘q)', () => {
    const exp = read('../expenses/expenses.service.ts');
    expect(exp).toContain('reverseAt: previousSpentAt');
    expect(exp).toContain('occurredAt: expense.spentAt');
    const payroll = read('../payroll/payroll.service.ts');
    expect(payroll).toContain('occurredAt: previousPaidAt');
    expect(payroll).toContain('occurredAt: payment.paidAt');
  });

  it('to‘lov qaytarishda qayta yozuv BUGUNGA (eski kun hisobi siljimaydi)', () => {
    const pay = read('../payments/payments.service.ts');
    expect(pay).toContain('await this.postPaymentToLedger(manager, payment, userId, new Date());');
  });
});

describe('Chiqimning kassasi — YOZGAN odamniki, tasdiqlovchiniki emas', () => {
  it('manbasiz korxona puli chiqimi yozgan odamning kassasiga bog‘lanadi', () => {
    const exp = read('../expenses/expenses.service.ts');
    expect(exp).toMatch(/fillCashSource[\s\S]{0,1800}expense\.createdById/);
    expect(exp).toContain('await this.fillCashSource(manager, expense);');
  });

  it('qayta qurishda ham aktyor — yozgan odam', () => {
    expect(read('ledger.service.ts')).toContain('actor: e.createdById ?? e.reviewedById');
  });
});

describe('Pul qulflanib qolmaydi', () => {
  const svc = read('money-places.service.ts');

  it('ishdan ketgan / roli o‘zgargan kassirning kassasi umumiy bo‘ladi', () => {
    const resolver = read('money-place-resolver.service.ts');
    expect(resolver).toContain('async releaseOrphanedDrawers(');
    // Naqd kassaga faqat kassir mas'ul (0-qoida) — boshqa roldagi egasi bo'shatiladi.
    expect(resolver).toContain("AND u.role = 'cashier'");
    expect(svc).toContain('await this.resolver.releaseOrphanedDrawers(manager, companyId);');
    expect(read('../reports/cash-close.service.ts')).toContain('releaseOrphanedDrawers');
    // Mas'ulsiz qolgan nomli kassa «Asosiy kassa» bo'lib qolmasin.
    expect(resolver).toContain('name: IsNull()');
  });

  it('pulli KARTA ham, kutilayotgan o‘tkazmasi bor joy ham arxivlanmaydi', () => {
    expect(svc).toContain("'Kartada pul bor — avval uni boshqa joyga o‘tkazing, keyin arxivlang'");
    expect(svc).toContain("'Bu joyda qabul kutayotgan o‘tkazma bor — avval uni yakunlang'");
  });

  it('arxivdagi joyga osilgan eski o‘tkazmani rad etish / bekor qilish mumkin', () => {
    expect(svc).toContain('this.loadPlace(manager, companyId, t.toPlaceId, true)');
    expect(svc).toContain('this.loadPlace(manager, companyId, t.fromPlaceId, true)');
  });
});

describe('Sexdagi umumiy kassa — kassirniki (0-qoida)', () => {
  it('rahbar umumiy kassaga o‘zicha tegmaydi — kassir bor-yo‘qligidan qat’i nazar', () => {
    expect(isCashierHeld(main, admin)).toBe(true);
    // Kassirning o'zi va rahbarning o'z kassasi — tegishli emas.
    expect(isCashierHeld(main, cashier)).toBe(false);
    expect(isCashierHeld(own, admin)).toBe(false);
    // Istisno ATAYLAB yo'q (kassirsiz sexda «Ishga tayyorlik» to'siq ko'rsatadi).
    expect(isCashierHeld.length).toBe(2);
  });

  it('pulni faqat kassir qabul qiladi', () => {
    expect(isCashReceiver(cashier)).toBe(true);
    expect(isCashReceiver(admin)).toBe(false);
    expect(isCashReceiver({ role: UserRole.OPERATOR })).toBe(false);
    const pay = read('../payments/payments.service.ts');
    expect(pay.match(/if \(!isCashReceiver\(user\)\)/g)?.length).toBeGreaterThanOrEqual(4);
  });

  it('o‘tkazma, rahbar puli, chiqim, oylik va kun yopish shu qoidaga bo‘ysunadi', () => {
    const svc = read('money-places.service.ts');
    expect(svc).toContain('if (isCashierHeld(toRef(from), user))');
    expect(svc).toContain('!isCashierHeld(toRef(to), user)');
    expect(svc).toContain('if (t.createdById === user.userId)');
    expect(read('owner-money.service.ts')).toContain('throw new ForbiddenException(CASHIER_HELD_MESSAGE)');
    expect(read('../expenses/expenses.service.ts')).toContain('return !isCashierHeld(place, user);');
    expect(read('../payroll/payroll.service.ts')).toContain('if (place && isCashierHeld(place, user))');
    expect(read('../reports/cash-close.service.ts')).toContain(
      'if (!canManagePlace(place, user) || isCashierHeld(place, user))',
    );
  });

  it('kassirsiz sex — «Ishga tayyorlik»da TO‘SIQ', () => {
    expect(read('../../common/settings/company-readiness.ts')).toContain(
      "item('cashier', 'blocker', input.activeCashiers > 0)",
    );
  });
});

describe('O‘tkazma: takror, xabar va nizo', () => {
  it('mijoz kaliti bilan qayta yuborilgan so‘rov ikkinchi o‘tkazma yaratmaydi', () => {
    const svc = read('money-places.service.ts');
    expect(svc).toContain('findByRequest(companyId, requestId)');
    expect(svc).toContain("'23505'");
    const entity = read('../../entities/money-transfer.entity.ts');
    expect(entity).toContain("'UQ_money_transfers_request'");
  });

  it('xabar yiqilsa amal 500 bo‘lmaydi', () => {
    const svc = read('money-places.service.ts');
    expect(svc).not.toMatch(/await this\.notify\('(pending|confirmed|rejected|cancelled)'/);
    expect(read('../reports/cash-close.service.ts')).toContain('Kassa farqi xabari yuborilmadi');
  });

  it('rad etishda sabab majburiy; bekor qilinsa oluvchiga xabar boradi', () => {
    expect(read('dto/money-transfer.dto.ts')).toContain("@IsNotEmpty({ message: 'Rad etish sababini yozing' })");
    const staff = [
      { id: 'a', role: UserRole.COMPANY_ADMIN },
      { id: 'c', role: UserRole.CASHIER },
    ];
    // Bekor qilish — «qabul qiling» xabarini olganlarga (topshirgan odamga emas).
    expect(
      moneyTransferRecipients('cancelled', {
        toKind: MoneyPlaceKind.OWNER_CASH,
        toUserId: 'a',
        staff,
        createdById: 'c',
        actorId: 'c',
      }),
    ).toEqual(['a']);
  });

  it('kassir tarixi SQL’da filtrlanadi (korxonaning oxirgi 100 tasidan emas)', () => {
    expect(read('money-places.service.ts')).toContain('{ companyId, status, fromPlaceId: In(mine) }');
  });
});

describe('O‘tish: «Rahbar kassasidagi pul qutidami?»', () => {
  const svc = read('money-places.service.ts');

  it('bir martalik: javob bazada, pul kassir tasdig‘isiz o‘tmaydi', () => {
    expect(svc).toContain('place.moveHintResolvedAt ||');
    // Faqat to'lovdan tushgan naqd — kassir topshirgan pul haqiqatan rahbarda.
    expect(svc).toMatch(/ownerMoveHint[\s\S]{0,1600}l\.ref_type = :payment/);
    // Oddiy o'tkazma yo'li: 0-qoida va ikki tomonlama tasdiq aylanib o'tilmaydi.
    expect(svc).toMatch(/answerOwnerMoveHint[\s\S]{0,2200}await this\.create\(/);
    expect(read('../../entities/money-place.entity.ts')).toContain("'move_hint_resolved_at'");
  });
});

describe('Smena topshirish — farq topshirgan kassirga (6-qoida)', () => {
  const svc = read('cash-shift.service.ts');

  it('ikki tomonlama: o‘zi sanaganini o‘zi qabul qilmaydi, rahbar ushlamaydi', () => {
    expect(svc).toContain('if (r.countedById === user.userId)');
    expect(svc).toContain('return canManagePlace(place, user) && !isCashierHeld(place, user);');
  });

  it('eskirgan sanoq qabul qilinmaydi — belgi QOLDIQ, vaqt emas', () => {
    expect(svc).toContain('Math.abs(now - Number(r.expectedCash)) >= CENT');
    // Vaqt bo'yicha solishtirish ilova/baza soati farqida ishlamagan.
    expect(svc).not.toContain('MoreThan(');
  });

  it('farq qabulda daftarga tushadi; qayta qurish va tekshiruv qamraydi', () => {
    expect(svc).toContain('LedgerService.deriveFromCashShift(saved)');
    const ledger = read('ledger.service.ts');
    expect(ledger).toMatch(/shifts\.map\(\(s\) => \(\{\s*refId: s\.id,\s*posting: LedgerService\.deriveFromCashShift\(s\)/);
    expect(ledger).toContain('- Number(shiftRow?.total ?? 0)');
  });

  it('farq bilan topshirishda sabab majburiy; xabar amalni yiqitmaydi', () => {
    expect(svc).toContain('if (Math.abs(difference) >= CENT && !note)');
    expect(svc).toContain('Smena farqi xabari yuborilmadi');
  });

  it('kun hisobi: smena farqi alohida qator, «Kim qancha» daftardan', () => {
    const close = read('../reports/cash-close.service.ts');
    expect(close).toContain('r.refType === LedgerRefType.CASH_SHIFT');
    expect(close).toContain('private async byPerson(');
  });
});
