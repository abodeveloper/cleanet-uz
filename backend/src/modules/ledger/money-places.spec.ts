import { readFileSync } from 'fs';
import { join } from 'path';
import {
  LedgerAccount,
  MoneyPlaceKind,
  MoneyTransferStatus,
  UserRole,
} from '../../common/enums';
import type { MoneyTransfer } from '../../entities/money-transfer.entity';
import { LedgerService } from './ledger.service';
import { canManagePlace, canSeePlaceBalance, isMerchantPlace, placeUserName } from './money-place-rules';

/**
 * Kassalar (pul joylari). Ilgari naqd korxona bo'yicha bitta edi va
 * kassirdan rahbarga topshirish «Inkassatsiya» bo'lib BANKka yozilardi.
 */
const admin = { userId: 'a', role: UserRole.COMPANY_ADMIN };
const cashier = { userId: 'c', role: UserRole.CASHIER };
const other = { userId: 'x', role: UserRole.CASHIER };
const drawerC = { kind: MoneyPlaceKind.CASH_DRAWER, userId: 'c' };
const main = { kind: MoneyPlaceKind.CASH_DRAWER, userId: null };
const owner = { kind: MoneyPlaceKind.OWNER_CASH, userId: null };
const bank = { kind: MoneyPlaceKind.BANK, userId: null };

describe('Kassa huquqlari', () => {
  it('kassir kassasini faqat egasi boshqaradi — rahbar ham o‘zicha olmaydi', () => {
    expect(canManagePlace(drawerC, cashier)).toBe(true);
    expect(canManagePlace(drawerC, other)).toBe(false);
    expect(canManagePlace(drawerC, admin)).toBe(false);
  });

  it('umumiy kassa — rahbar va har kassir; rahbar kassasi va bank — rahbar', () => {
    expect(canManagePlace(main, cashier)).toBe(true);
    expect(canManagePlace(main, admin)).toBe(true);
    expect(canManagePlace(owner, admin)).toBe(true);
    expect(canManagePlace(owner, cashier)).toBe(false);
    expect(canManagePlace(bank, cashier)).toBe(false);
  });

  it('kassir rahbar kassasi va boshqa kassir balansini ko‘rmaydi; rahbar hammasini', () => {
    expect(canSeePlaceBalance(owner, cashier)).toBe(false);
    expect(canSeePlaceBalance({ kind: MoneyPlaceKind.CASH_DRAWER, userId: 'x' }, cashier)).toBe(false);
    expect(canSeePlaceBalance(drawerC, admin)).toBe(true);
  });
});

describe('O‘tkazma → daftar', () => {
  const t = (over: Partial<MoneyTransfer>) =>
    ({
      id: 't1',
      fromPlaceId: 'p-c',
      toPlaceId: 'p-o',
      amount: '200000.00',
      status: MoneyTransferStatus.CONFIRMED,
      note: null,
      createdAt: new Date('2026-10-04T06:00:00Z'),
      resolvedAt: new Date('2026-10-04T07:00:00Z'),
      ...over,
    }) as MoneyTransfer;
  const kinds = new Map([
    ['p-c', MoneyPlaceKind.CASH_DRAWER],
    ['p-o', MoneyPlaceKind.OWNER_CASH],
    ['p-b', MoneyPlaceKind.BANK],
  ]);

  it('kassa → kassa: naqd ichida qoladi, ikkala qator ham o‘z kassasi bilan', () => {
    const p = LedgerService.deriveFromTransfer(t({}), kinds)!;
    expect(p.lines).toEqual([
      { account: LedgerAccount.CASH, placeId: 'p-o', debit: 200000 },
      { account: LedgerAccount.CASH, placeId: 'p-c', credit: 200000 },
    ]);
    expect(p.occurredAt.toISOString()).toBe('2026-10-04T07:00:00.000Z');
  });

  it('kassa → bank: bank hisobiga (joysiz)', () => {
    const p = LedgerService.deriveFromTransfer(t({ toPlaceId: 'p-b' }), kinds)!;
    expect(p.lines[0]).toEqual({ account: LedgerAccount.BANK, placeId: null, debit: 200000 });
  });

  it('tasdiqlanmagan o‘tkazma daftarga tushmaydi — pul hali beruvchida', () => {
    for (const status of [
      MoneyTransferStatus.PENDING,
      MoneyTransferStatus.REJECTED,
      MoneyTransferStatus.CANCELLED,
    ]) {
      expect(LedgerService.deriveFromTransfer(t({ status }), kinds)).toBeNull();
    }
  });
});

describe('Daftar naqdni kassaga bog‘laydi', () => {
  const ledger = readFileSync(join(__dirname, 'ledger.service.ts'), 'utf8');

  it('naqd qatoriga joy yoziladi: oldingi qator → aktyor kassasi', () => {
    expect(ledger).toMatch(/l\.account === LedgerAccount\.CASH\s*\?\s*placeFor\(l\)/);
    // Karta qatori — qaysi karta har doim aniq beriladi.
    expect(ledger).toMatch(/l\.account === LedgerAccount\.CARD\s*\?\s*\(l\.placeId \?\? null\)/);
    expect(ledger).toContain('this.places.placeForActor(');
  });

  it('teskari yozuv hisob + KASSA bo‘yicha (pul chiqqan kassaga qaytadi)', () => {
    const rev = ledger.slice(ledger.indexOf('async reverseByRef('));
    expect(rev.slice(0, 2500)).toContain("`${e.account}|${e.placeId ?? ''}`");
  });

  it('qayta qurish aktyor bilan va o‘tkazmalarni ham tiklaydi', () => {
    const rebuild = ledger.slice(ledger.indexOf('async rebuild('));
    expect(rebuild).toContain('actor: p.confirmedById ?? p.recordedById ?? p.collectedById');
    expect(rebuild).toContain('LedgerService.deriveFromTransfer(t, kinds)');
  });

  it('kassa yopish — KASSA bo‘yicha, daftardan, o‘tkazmalar alohida qator', () => {
    const svc = readFileSync(join(__dirname, '../reports/cash-close.service.ts'), 'utf8');
    // Shu kassaning qatorlari (joysiz eskilari — «Asosiy kassa»).
    expect(svc).toContain("w.where('l.place_id = :placeId'");
    expect(svc).toContain("if (isMain) w.orWhere('l.place_id IS NULL')");
    // Kassa farqi yopishning o'zi — kutilgan summaga kirmaydi.
    expect(svc).toContain("l.ref_type != :close");
    expect(svc).toContain('transfersIn');
    expect(svc).toContain('transfersOut');
    // Kassani uni USHLAB TURGAN odam yopadi: umumiy kassani — kassir (0-qoida).
    expect(svc).toContain('if (!canManagePlace(place, user) || isCashierHeld(place, user))');
  });

  it('davr qulfi faqat eski korxona bo‘yicha yopishga qaraydi', () => {
    const lock = readFileSync(join(__dirname, '../../common/services/period-lock.service.ts'), 'utf8');
    expect(lock).toContain('placeId: IsNull()');
  });
});

describe('Boshlang‘ich qoldiq', () => {
  const place = (over: Record<string, unknown>) =>
    ({
      id: 'p1',
      kind: MoneyPlaceKind.OWNER_CASH,
      openingBalance: '5000000.00',
      openingAt: new Date('2026-09-01T00:00:00Z'),
      ...over,
    }) as never;

  it('joyga debit, kapitalga credit — daromad EMAS', () => {
    const p = LedgerService.deriveFromOpening(place({}))!;
    expect(p.lines).toEqual([
      { account: LedgerAccount.CASH, placeId: 'p1', debit: 5_000_000 },
      { account: LedgerAccount.OPENING_EQUITY, credit: 5_000_000 },
    ]);
    expect(p.lines.some((l) => l.account === LedgerAccount.REVENUE)).toBe(false);
    // Sana — kiritilgan kun: tuzatish qoldiqni boshqa kunga ko'chirmasin.
    expect(p.occurredAt).toEqual(new Date('2026-09-01T00:00:00Z'));
  });

  it('bank → bank hisobi, karta → o‘sha karta', () => {
    const b = LedgerService.deriveFromOpening(place({ kind: MoneyPlaceKind.BANK }))!;
    expect(b.lines[0].account).toBe(LedgerAccount.BANK);
    const c = LedgerService.deriveFromOpening(place({ kind: MoneyPlaceKind.CARD }))!;
    expect(c.lines[0]).toMatchObject({ account: LedgerAccount.CARD, placeId: 'p1' });
  });

  it('nol yoki kiritilmagan — yozuv yo‘q', () => {
    expect(LedgerService.deriveFromOpening(place({ openingBalance: '0.00' }))).toBeNull();
    expect(LedgerService.deriveFromOpening(place({ openingAt: null }))).toBeNull();
  });

  it('qayta qurish va solishtirish boshlang‘ich qoldiqni ham qamraydi', () => {
    const ledger = readFileSync(join(__dirname, 'ledger.service.ts'), 'utf8');
    expect(ledger.slice(ledger.indexOf('async rebuild('))).toContain(
      'LedgerService.deriveFromOpening(pl)',
    );
    expect(ledger).toContain('ledgerVal(LedgerAccount.OPENING_EQUITY)');
  });

  it('faqat rahbar; Click’ga kiritilmaydi; tuzatish teskari yozuv bilan, O‘SHA sanada', () => {
    const svc = readFileSync(join(__dirname, 'money-places.service.ts'), 'utf8');
    const fn = svc.slice(svc.indexOf('async setOpening('), svc.indexOf('private async accountBalance('));
    expect(fn).toContain('user.role !== UserRole.COMPANY_ADMIN');
    expect(fn).toContain('isMerchantPlace(place.kind)');
    expect(fn).toContain('reverseByRef(manager, LedgerRefType.MONEY_PLACE, place.id');
    // Sana: tuzatishda O'SHA sana, birinchi kiritishda — joyning birinchi
    // harakatidan oldin (tarixda manfiy qoldiq chiqmasin).
    expect(fn).toContain('place.openingAt ?? (await this.firstMovementBefore(');
  });

  it('kunlik yopishda KIRIM emas — «kun boshidagi pul»ga qo‘shiladi', () => {
    const svc = readFileSync(join(__dirname, '../reports/cash-close.service.ts'), 'utf8');
    expect(svc).toContain('r.refType !== LedgerRefType.MONEY_PLACE');
    expect(svc).toContain('(opening + openingToday).toFixed(2)');
  });
});

describe('Daftarni qayta qurish kassani ko‘chirmaydi', () => {
  const ledger = readFileSync(join(__dirname, 'ledger.service.ts'), 'utf8');

  it('naqd to‘lovning kassasi to‘lovning O‘ZIDAN — rolga qaramaydi', () => {
    const cash = {
      id: 'p',
      status: 'completed',
      amount: '50000.00',
      paymentMethod: 'cash',
      cashPlaceId: 'drawer-1',
      createdAt: new Date(),
    } as never;
    expect(LedgerService.deriveFromPayment(cash)!.lines[0]).toEqual({
      account: LedgerAccount.CASH,
      placeId: 'drawer-1',
      debit: 50000,
    });
    // Hali muhrlanmagan (yangi) to'lov — joyni `post()` aniqlaydi.
    const fresh = { ...(cash as object), cashPlaceId: null } as never;
    expect(LedgerService.deriveFromPayment(fresh)!.lines[0]).toEqual({
      account: LedgerAccount.CASH,
      debit: 50000,
    });
  });

  it('kassa birinchi yozuvda muhrlanadi va `save()` uni bo‘shatolmaydi', () => {
    const post = ledger.slice(ledger.indexOf('async post('), ledger.indexOf('async postSource('));
    expect(post).toContain('UPDATE payments SET cash_place_id = $1');
    expect(post).toContain('cash_place_id IS NULL');
    const entity = readFileSync(join(__dirname, '../../entities/payment.entity.ts'), 'utf8');
    expect(entity).toMatch(/name: 'cash_place_id'[^)]*update: false/);
  });

  it('boshqa manbalar (eski chiqim, oylik) — o‘chirishdan OLDINGI kassasida qoladi', () => {
    const rebuild = ledger.slice(ledger.indexOf('async rebuild('));
    // Manba yozuvi o'chirilishidan oldin kassasi o'qib olinadi.
    expect(rebuild.indexOf('this.postedSources(')).toBeLessThan(
      rebuild.indexOf('manager.delete(LedgerEntry, { companyId, refType, refId })'),
    );
    expect(rebuild).toContain('cashPlaceHint: now?.cashPlaceId ?? null');
    expect(rebuild).toContain(`FILTER (WHERE o.account = 'cash' AND o.place_id IS NOT NULL))[1] AS "cashPlaceId"`);
    // Tartib: oldingi qator → eslab qolingan kassa → aktyorning roli.
    const resolver = ledger.slice(ledger.indexOf('private async placeResolverFor('));
    expect(resolver.indexOf('opts?.cashPlaceHint')).toBeLessThan(resolver.indexOf('placeForActor('));
  });
});

describe('Pul harakati (cash-flow)', () => {
  const ledger = readFileSync(join(__dirname, 'ledger.service.ts'), 'utf8');
  const fn = ledger.slice(ledger.indexOf('async getCashFlow('), ledger.indexOf('async reconcile('));

  it('manba bo‘yicha SOF — tuzatish va kassadan kassaga o‘tkazma shishirmaydi', () => {
    expect(fn).toContain("addGroupBy('COALESCE(l.ref_id, l.transaction_id)')");
    expect(fn).not.toContain("'inflow')");
  });

  it('boshlang‘ich qoldiq KIRIM emas — «boshidagi qoldiq»ga qo‘shiladi', () => {
    expect(fn).toContain('r.refType === LedgerRefType.MONEY_PLACE');
  });
});

describe('Rahbar pul oladi / kiritadi', () => {
  const move = (over: Record<string, unknown>) =>
    ({
      id: 'm1',
      kind: 'draw',
      placeId: 'p-o',
      amount: '1000000.00',
      note: null,
      occurredAt: new Date('2026-10-04T10:00:00Z'),
      cancelledAt: null,
      ...over,
    }) as never;

  it('olish: kapitalga debit, kassadan credit — XARAJAT EMAS', () => {
    const p = LedgerService.deriveFromOwnerMovement(move({}), MoneyPlaceKind.OWNER_CASH)!;
    expect(p.lines).toEqual([
      { account: LedgerAccount.OWNER_EQUITY, debit: 1_000_000 },
      { account: LedgerAccount.CASH, placeId: 'p-o', credit: 1_000_000 },
    ]);
    const touched = p.lines.map((l) => l.account);
    expect(touched).not.toContain(LedgerAccount.OPERATING_EXPENSE);
    expect(touched).not.toContain(LedgerAccount.REVENUE);
  });

  it('kiritish: kassaga debit, kapitalga credit — DAROMAD EMAS; bankka ham bo‘ladi', () => {
    const p = LedgerService.deriveFromOwnerMovement(
      move({ kind: 'contribution' }),
      MoneyPlaceKind.BANK,
    )!;
    expect(p.lines[0]).toMatchObject({ account: LedgerAccount.BANK, debit: 1_000_000 });
    expect(p.lines[1]).toEqual({ account: LedgerAccount.OWNER_EQUITY, credit: 1_000_000 });
  });

  it('bekor qilingan yozuv daftarga tushmaydi', () => {
    expect(
      LedgerService.deriveFromOwnerMovement(move({ cancelledAt: new Date() }), MoneyPlaceKind.OWNER_CASH),
    ).toBeNull();
  });

  it('faqat rahbar, o‘zi boshqaradigan joydan; naqdda bor puldan ko‘p olinmaydi', () => {
    const svc = readFileSync(join(__dirname, 'owner-money.service.ts'), 'utf8');
    expect(svc).toContain('user.role !== UserRole.COMPANY_ADMIN');
    expect(svc).toContain('this.ledger.assertUsableSource(manager, companyId, input.placeId, user)');
    const create = svc.slice(svc.indexOf('async create('), svc.indexOf('async cancel('));
    expect(create).toContain('this.places.assertAvailable(');
    // O'chirilmaydi — bekor qilinadi, daftarga teskari yozuv bilan.
    expect(svc).toContain('reverseByRef(manager, LedgerRefType.OWNER_MOVEMENT');
    expect(svc).not.toMatch(/manager\.(delete|remove)\(/);
  });

  it('qayta qurish va solishtirish rahbar yozuvlarini qamraydi', () => {
    const ledger = readFileSync(join(__dirname, 'ledger.service.ts'), 'utf8');
    expect(ledger.slice(ledger.indexOf('async rebuild('))).toContain(
      'LedgerService.deriveFromOwnerMovement(',
    );
    expect(ledger).toContain('ledgerVal(LedgerAccount.OWNER_EQUITY)');
  });

  it('foyda-zarar rahbar puliga QARAMAYDI; «olish mumkin» — foydadan EMAS, bo‘sh puldan', () => {
    const reports = readFileSync(join(__dirname, '../reports/reports.service.ts'), 'utf8');
    const pnl = reports.slice(reports.indexOf('async getPnl('), reports.indexOf('async getPnl(') + 9000);
    expect(pnl).not.toContain('OwnerMovement');
    const svc = readFileSync(join(__dirname, 'owner-money.service.ts'), 'utf8');
    const fn = svc.slice(svc.indexOf('async summary('), svc.indexOf('async setReserve('));
    expect(fn).toContain('money - owedToStaff - pendingExpenses - reserve');
    // Davr ham, foyda ham yo'q — ish haqi ritmi kalendar oyga bog'liq emas.
    expect(fn).not.toMatch(/getPnl|profit|THIS_MONTH/);
    // Click'dan to'g'ridan-to'g'ri olib bo'lmaydi — qo'ldagi pulga kirmaydi.
    expect(fn).toContain('!isMerchantPlace(p.kind)');
  });

  it('kunlik yopishda alohida qator — kirim/chiqimga aralashmaydi', () => {
    const svc = readFileSync(join(__dirname, '../reports/cash-close.service.ts'), 'utf8');
    expect(svc).toContain('r.refType === LedgerRefType.OWNER_MOVEMENT');
    expect(svc).toContain('ownerOut: ownerOut.toFixed(2)');
  });
});

describe('Kassa — JOY, odam emas', () => {
  const resolver = readFileSync(join(__dirname, 'money-place-resolver.service.ts'), 'utf8');
  const svc = readFileSync(join(__dirname, 'money-places.service.ts'), 'utf8');

  it('pul QAYERDA tursa o‘sha yerga: kassir ham, RAHBAR ham — asosiy kassa', () => {
    expect(resolver).not.toContain('drawerFor(');
    expect(svc).not.toContain('drawerFor(');
    const fn = resolver.slice(resolver.indexOf('async placeForActor('), resolver.indexOf('async defaultSpendPlace('));
    // Rahbar qabul qilgan naqd endi «Rahbar kassasi»ga AVTOMATIK tushmaydi
    // (kassa-model.md, 1-qoida) — faqat kassir topshirganda.
    expect(fn).not.toContain('ownerCashFor(');
    expect(fn).not.toContain('MoneyPlaceKind.OWNER_CASH)');
    // Faqat rahbar qo'lda biriktirgan, ochiq kassa.
    expect(fn).toContain('archivedAt: IsNull()');
    expect(fn).not.toContain('manager.save(');
  });

  it('pulli qo‘shimcha kassa yopilmaydi; bir xodim — bitta ochiq kassa', () => {
    const fn = svc.slice(svc.indexOf('async saveCard('), svc.indexOf('async saveCard(') + 4000);
    expect(fn).toContain('Kassada pul bor');
    expect(fn).toContain('allaqachon boshqa kassaga mas’ul');
  });
});

describe('Kunni yopish va pul topshirish — ALOHIDA amallar', () => {
  const svc = readFileSync(join(__dirname, '../reports/cash-close.service.ts'), 'utf8');

  it('yopish pul topshirmaydi', () => {
    const fn = svc.slice(svc.indexOf('  async save('), svc.indexOf('  async reopen('));
    expect(fn).not.toContain('this.moneyPlaces.create(');
    expect(fn).not.toContain('handoverTransferId');
  });

  it('kunlar ZANJIR: faqat oxirgi yopilgan kun qayta ochiladi, keyingisi yopilgan bo‘lsa oldingisi yopilmaydi', () => {
    const reopen = svc.slice(svc.indexOf('  async reopen('), svc.indexOf('  private async build('));
    expect(reopen).toContain('laterClosedDate(');
    expect(reopen).toContain('Faqat oxirgi yopilgan kun qayta ochiladi');
    const save = svc.slice(svc.indexOf('  async save('), svc.indexOf('  async reopen('));
    expect(save).toContain('laterClosedDate(');
    expect(save).toContain('kunlar ketma-ket yopiladi');
  });

  it('qayta ochilgan kun YANGIDAN sanaladi — eski sanoq tozalanadi', () => {
    const fn = svc.slice(svc.indexOf('  async reopen('), svc.indexOf('  private async build('));
    expect(fn).toContain('record.countedCash = null');
  });

  it('qayta ochish topshirishlarga tegmaydi — faqat farq teskari yoziladi', () => {
    const fn = svc.slice(svc.indexOf('  async reopen('), svc.indexOf('  private async build('));
    expect(fn).not.toContain('MoneyTransferStatus.CANCELLED');
    expect(fn).toContain('reverseByRef(');
  });
});

describe('Bank va Click — kerak bo‘lganda', () => {
  const svc = readFileSync(join(__dirname, 'money-places.service.ts'), 'utf8');
  it('doim faqat ikki kassa ochiladi; Bank/Click — Click harakati yoki qo‘lda', () => {
    const fn = svc.slice(svc.indexOf('private async ensurePlaces('), svc.indexOf('private async activatePlace('));
    expect(fn).not.toContain('MoneyPlaceKind.BANK);\n    await');
    // Onlayn hisob (Click, Rahmat) faqat unda HARAKAT bo'lsa ochiladi.
    expect(fn).toContain('if (!used) continue;');
    expect(fn).toContain('[LedgerAccount.CLICK, MoneyPlaceKind.CLICK]');
    expect(fn).toContain('[LedgerAccount.RAHMAT, MoneyPlaceKind.RAHMAT]');
    expect(svc).toContain('async addBank(');
    // Click tushumi bankni o'zi ochadi.
    const settle = svc.slice(svc.indexOf('async settleClick('));
    expect(settle).toContain('this.activatePlace(manager, companyId, MoneyPlaceKind.BANK)');
  });
});

describe('O‘tkazma xabari — kimga', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { moneyTransferRecipients } = require('./money-transfer-notification');
  const staff = [
    { id: 'a', role: UserRole.COMPANY_ADMIN },
    { id: 'c', role: UserRole.CASHIER },
    { id: 'x', role: UserRole.CASHIER },
  ];
  const base = { staff, createdById: 'c', actorId: 'c' };

  it('kassir kassasiga — faqat o‘sha kassir', () => {
    expect(
      moneyTransferRecipients('pending', { ...base, toKind: MoneyPlaceKind.CASH_DRAWER, toUserId: 'x', actorId: 'a' }),
    ).toEqual(['x']);
  });

  it('rahbar kassasiga — rahbar; umumiy kassaga — faqat KASSIRLAR (0-qoida, aktyorsiz)', () => {
    expect(moneyTransferRecipients('pending', { ...base, toKind: MoneyPlaceKind.OWNER_CASH, toUserId: null })).toEqual(['a']);
    expect(moneyTransferRecipients('pending', { ...base, toKind: MoneyPlaceKind.CASH_DRAWER, toUserId: null })).toEqual(['x']);
  });

  it('qabul qilindi / rad etildi — topshirgan odamga', () => {
    expect(
      moneyTransferRecipients('confirmed', { ...base, toKind: MoneyPlaceKind.OWNER_CASH, toUserId: null, actorId: 'a' }),
    ).toEqual(['c']);
  });
});

describe('Pul qayerdan chiqdi (manba)', () => {
  it('kassa → naqd, karta → karta, bank → bank; tanlanmagan → naqd (aktyor kassasi)', () => {
    expect(LedgerService.sourceLine('k', MoneyPlaceKind.CASH_DRAWER)).toEqual({ account: LedgerAccount.CASH, placeId: 'k' });
    expect(LedgerService.sourceLine('c', MoneyPlaceKind.CARD)).toEqual({ account: LedgerAccount.CARD, placeId: 'c' });
    expect(LedgerService.sourceLine('b', MoneyPlaceKind.BANK)).toEqual({ account: LedgerAccount.BANK, placeId: null });
    expect(LedgerService.sourceLine(null, null)).toEqual({ account: LedgerAccount.CASH });
  });

  it('kartadan berilgan oylik kassadan chiqmaydi', () => {
    const p = LedgerService.deriveFromEmployeePayment(
      { id: 'e', amount: '500000.00', paidAt: new Date(), note: null, sourcePlaceId: 'c' } as never,
      MoneyPlaceKind.CARD,
    )!;
    expect(p.lines[1]).toEqual({ account: LedgerAccount.CARD, placeId: 'c', credit: 500000 });
  });

  it('karta — rahbar va egasi boshqaradi, boshqa kassir emas', () => {
    const card = { kind: MoneyPlaceKind.CARD, userId: 'c' };
    expect(canManagePlace(card, admin)).toBe(true);
    expect(canManagePlace(card, cashier)).toBe(true);
    expect(canManagePlace(card, other)).toBe(false);
    expect(canManagePlace({ kind: MoneyPlaceKind.CARD, userId: null }, cashier)).toBe(false);
  });

  it('oylik va chiqim manbani SERVERDA tekshiradi', () => {
    const payroll = readFileSync(join(__dirname, '../payroll/payroll.service.ts'), 'utf8');
    const expenses = readFileSync(join(__dirname, '../expenses/expenses.service.ts'), 'utf8');
    expect(payroll).toContain('this.ledgerService.assertUsableSource(');
    expect(expenses).toContain('this.ledgerService.assertUsableSource(');
  });
});

describe('Kartaga o‘tkazma (qo‘lda Click) → daftar', () => {
  const pay = (over: Record<string, unknown>) =>
    ({
      id: 'p1',
      status: 'completed',
      amount: '225000.00',
      paymentMethod: 'click',
      externalProvider: null,
      placeId: null,
      confirmedAt: new Date('2026-10-04T10:00:00Z'),
      createdAt: new Date('2026-10-04T09:00:00Z'),
      ...over,
    }) as never;

  it('karta ko‘rsatilgan — pul O‘SHA kartaga', () => {
    const p = LedgerService.deriveFromPayment(pay({ placeId: 'card-1' }))!;
    expect(p.lines[0]).toEqual({ account: LedgerAccount.CARD, placeId: 'card-1', debit: 225000 });
  });

  it('kartasiz (eski yozuv) — umumiy «Click»', () => {
    const p = LedgerService.deriveFromPayment(pay({}))!;
    expect(p.lines[0]).toEqual({ account: LedgerAccount.CLICK, debit: 225000 });
  });

  it('onlayn Click merchant hisobida qoladi — karta e’tiborsiz', () => {
    const p = LedgerService.deriveFromPayment(pay({ externalProvider: 'click', placeId: 'card-1' }))!;
    expect(p.lines[0]).toEqual({ account: LedgerAccount.CLICK, debit: 225000 });
  });

  it('naqd to‘lovda karta e’tiborsiz', () => {
    const p = LedgerService.deriveFromPayment(pay({ paymentMethod: 'cash', placeId: 'card-1' }))!;
    expect(p.lines[0].account).toBe(LedgerAccount.CASH);
  });

  it('karta serverda tekshiriladi va naqd qatorda saqlanmaydi', () => {
    const svc = readFileSync(join(__dirname, '../payments/payments.service.ts'), 'utf8');
    expect(svc).toContain('this.ledgerService.assertCardTarget(');
    expect(svc).toContain('line.paymentMethod === PaymentMethod.CLICK ? (line.placeId ?? null) : null');
    // Onlayn Click yoqilgan korxonada kartaga o'tkazma HAM taqiqlanadi —
    // karta ko'rsatilgani istisno emas.
    expect(svc).not.toContain('l.paymentMethod === PaymentMethod.CLICK && !l.placeId');
    const guard = svc.slice(svc.indexOf('private async assertManualClickAllowed('));
    expect(guard.slice(0, 1400)).toContain('lines.some((l) => l.paymentMethod === PaymentMethod.CLICK)');
  });
});

describe('Click → bank tushumi', () => {
  it('Click hisobi — daftarda `click`, joysiz; faqat rahbar boshqaradi', () => {
    expect(LedgerService.sourceLine('k', MoneyPlaceKind.CLICK)).toEqual({ account: LedgerAccount.CLICK, placeId: null });
    const click = { kind: MoneyPlaceKind.CLICK, userId: null };
    expect(canManagePlace(click, admin)).toBe(true);
    expect(canManagePlace(click, cashier)).toBe(false);
  });

  it('tushum: Click → bank (o‘tkazma)', () => {
    const t = {
      id: 't', fromPlaceId: 'c', toPlaceId: 'b', amount: '980000.00',
      status: MoneyTransferStatus.CONFIRMED, note: null,
      createdAt: new Date(), resolvedAt: new Date(),
    } as MoneyTransfer;
    const p = LedgerService.deriveFromTransfer(
      t,
      new Map([['c', MoneyPlaceKind.CLICK], ['b', MoneyPlaceKind.BANK]]),
    )!;
    expect(p.lines).toEqual([
      { account: LedgerAccount.BANK, placeId: null, debit: 980000 },
      { account: LedgerAccount.CLICK, placeId: null, credit: 980000 },
    ]);
  });

  it('komissiya — Click hisobidan chiqim', () => {
    const p = LedgerService.deriveFromExpense(
      { id: 'e', status: 'approved', amount: '20000.00', category: 'bank_fee', paidBy: 'company_cash', sourcePlaceId: 'c', spentAt: new Date(), note: null } as never,
      MoneyPlaceKind.CLICK,
    )!;
    expect(p.lines).toEqual([
      { account: LedgerAccount.OPERATING_EXPENSE, debit: 20000 },
      { account: LedgerAccount.CLICK, placeId: null, credit: 20000 },
    ]);
  });

  it('o‘tkazma va komissiya BITTA tranzaksiyada; Click manba/oluvchi bo‘lolmaydi', () => {
    const svc = readFileSync(join(__dirname, 'money-places.service.ts'), 'utf8');
    const settle = svc.slice(svc.indexOf('async settleClick('), svc.indexOf('private async accountBalance('));
    expect(settle).toContain('this.dataSource.transaction(');
    expect(settle).toContain('ExpenseCategory.BANK_FEE');
    expect(settle).toContain('this.applyConfirm(');
    expect(svc).toContain('if (isMerchantPlace(to.kind)) {');
    expect(svc).toContain('hisobiga pul topshirib bo‘lmaydi`');
    const ledger = readFileSync(join(__dirname, 'ledger.service.ts'), 'utf8');
    expect(ledger).toContain('if (isMerchantPlace(place.kind)) {');
    expect(ledger).toContain('hisobidan to‘g‘ridan-to‘g‘ri pul berib bo‘lmaydi`');
  });

  it('Rahmat — Click bilan bir xil qoidada, lekin O‘Z hisobida', () => {
    expect(isMerchantPlace(MoneyPlaceKind.CLICK)).toBe(true);
    expect(isMerchantPlace(MoneyPlaceKind.RAHMAT)).toBe(true);
    for (const k of [MoneyPlaceKind.BANK, MoneyPlaceKind.CARD, MoneyPlaceKind.CASH_DRAWER, MoneyPlaceKind.OWNER_CASH]) {
      expect(isMerchantPlace(k)).toBe(false);
    }
    expect(LedgerService.sourceLine('k', MoneyPlaceKind.RAHMAT)).toEqual({ account: LedgerAccount.RAHMAT, placeId: null });
    const place = { kind: MoneyPlaceKind.RAHMAT, userId: null };
    expect(canManagePlace(place, admin)).toBe(true);
    expect(canManagePlace(place, cashier)).toBe(false);
  });
});

describe('Rahbar kassasi — ODAM bo‘yicha', () => {
  const admin2 = { userId: 'b', role: UserRole.COMPANY_ADMIN };
  const ownerA = { kind: MoneyPlaceKind.OWNER_CASH, userId: 'a' };
  const dir = __dirname;
  const resolver = readFileSync(join(dir, 'money-place-resolver.service.ts'), 'utf8');
  const svc = readFileSync(join(dir, 'money-places.service.ts'), 'utf8');

  it('rahbar faqat O‘Z kassasini boshqaradi; boshqa rahbar balansni ko‘radi, lekin ola olmaydi', () => {
    expect(canManagePlace(ownerA, admin)).toBe(true);
    expect(canManagePlace(ownerA, admin2)).toBe(false);
    expect(canSeePlaceBalance(ownerA, admin2)).toBe(true);
    expect(canManagePlace(ownerA, cashier)).toBe(false);
  });

  it('egasiz (eski yoki sobiq rahbarning) kassasini har qanday rahbar boshqaradi', () => {
    expect(canManagePlace(owner, admin2)).toBe(true);
  });

  it('nomga ism faqat bir nechta rahbar kassasi bo‘lganda qo‘shiladi', () => {
    const p = { kind: MoneyPlaceKind.OWNER_CASH, user: { fullName: 'Abbos' } };
    expect(placeUserName(p, false)).toBeNull();
    expect(placeUserName(p, true)).toBe('Abbos');
    // Qo'shimcha kassada ism har doim.
    expect(placeUserName({ kind: MoneyPlaceKind.CASH_DRAWER, user: { fullName: 'Sevara' } }, false)).toBe('Sevara');
  });

  it('rahbarga o‘tkazma xabari faqat O‘SHA rahbarga', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { moneyTransferRecipients } = require('./money-transfer-notification');
    const staff = [
      { id: 'a', role: UserRole.COMPANY_ADMIN },
      { id: 'b', role: UserRole.COMPANY_ADMIN },
      { id: 'c', role: UserRole.CASHIER },
    ];
    expect(
      moneyTransferRecipients('pending', {
        toKind: MoneyPlaceKind.OWNER_CASH,
        toUserId: 'b',
        staff,
        createdById: 'c',
        actorId: 'c',
      }),
    ).toEqual(['b']);
  });

  it('eski egasiz kassa birinchi murojaat qilgan rahbarga o‘tadi; sobiq rahbarniki egasiz qilinadi', () => {
    const fn = resolver.slice(resolver.indexOf('async ownerCashFor('), resolver.indexOf('async defaultOwnerCash('));
    expect(fn).toContain('userId: IsNull()');
    expect(fn).toContain('manager.update(MoneyPlace');
    const ensure = svc.slice(svc.indexOf('private async ensurePlaces('), svc.indexOf('private async ensurePlaces(') + 1800);
    expect(ensure).toContain("u.role = 'company_admin' AND u.is_active");
    expect(ensure).toContain('SET user_id = NULL');
  });
});

describe('Kassa/kartaga mas’ul — faqat rahbar yoki kassir', () => {
  const svc = readFileSync(join(__dirname, 'money-places.service.ts'), 'utf8');
  it('server boshqa roldagi xodimni rad etadi', () => {
    const fn = svc.slice(svc.indexOf('async saveCard('), svc.indexOf('async saveCard(') + 2500);
    // Naqd kassaga — faqat kassir (0-qoida), kartaga — rahbar yoki kassir.
    expect(fn).toContain(
      'kind === MoneyPlaceKind.CASH_DRAWER ? DRAWER_HOLDER_ROLES : MONEY_PLACE_HOLDER_ROLES',
    );
    expect(fn).toContain('if (!allowed.includes(owner.role))');
  });
  it('naqd kassaga mas’ul — faqat kassir', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { DRAWER_HOLDER_ROLES } = require('./money-place-rules');
    expect([...DRAWER_HOLDER_ROLES]).toEqual(['cashier']);
  });
  it('ro‘yxat faqat rahbar va kassir', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { MONEY_PLACE_HOLDER_ROLES } = require('./money-place-rules');
    expect([...MONEY_PLACE_HOLDER_ROLES].sort()).toEqual(['cashier', 'company_admin']);
  });
});
