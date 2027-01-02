import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, In, Repository } from 'typeorm';
import { DateRangePeriod } from '../../common/dto/date-range-query.dto';
import {
  ExpenseCategory,
  ExpensePaidBy,
  ExpenseStatus,
  LedgerAccount,
  LedgerEntryType,
  LedgerRefType,
  MoneyPlaceKind,
  MoneyTransferStatus,
  PaymentStatus,
  UserRole,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { isCollectedByStaff } from './payment-source';
import { assertCalendarDay, assertDayStarted } from '../../common/utils/money-date.util';
import { TenantService } from '../../common/services/tenant.service';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { CashCloseRecord } from '../../entities/cash-close-record.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { Expense } from '../../entities/expense.entity';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import {
  PayrollAdjustment,
  PayrollAdjustmentType,
} from '../../entities/payroll-adjustment.entity';
import { MoneyPlace } from '../../entities/money-place.entity';
import { MoneyTransfer } from '../../entities/money-transfer.entity';
import { Payment } from '../../entities/payment.entity';
import { User } from '../../entities/user.entity';
import { cashCloseOccurredAt, LedgerService } from '../ledger/ledger.service';
import { MoneyPlaceResolver } from '../ledger/money-place-resolver.service';
import { MoneyPlacesService } from '../ledger/money-places.service';
import {
  canManagePlace,
  canSeePlaceBalance,
  isCashierHeld,
  placeUserName,
  isMerchantPlace,
} from '../ledger/money-place-rules';

const CENT = 0.005;

export interface CashCloseQuery {
  date?: string;
  placeId?: string;
}

export interface SaveCashCloseInput {
  date: string;
  placeId?: string;
  countedCash: number | string;
  note?: string;
  close?: boolean;
  handoverAmount?: number;
  handoverToPlaceId?: string;
}

/**
 * Kunlik kassa yopish — BITTA KASSA bo'yicha.
 *
 * Raqamlar DAFTARDAN: kun boshidagi qoldiq + shu kassaning kun ichidagi
 * naqd qatorlari. Ro'yxatlar ham AYNAN o'sha qatorlardan (manba id'lari
 * bo'yicha) olinadi — shuning uchun «Naqd kirim» summasi pastdagi to'lovlar
 * ro'yxati bilan doim mos. Ilgari raqamlar manba jadvallaridan korxona
 * bo'yicha hisoblanardi: ikki kassirning puli bitta sanoqqa aralashardi.
 *
 * Ikki narsa ataylab KORXONA bo'yicha qoladi: haydovchilarda hali
 * topshirilmagan pul va tasdiqlanmagan chiqimlar — ular hali hech qaysi
 * kassada emas, lekin kassir ularni bilishi kerak.
 */
@Injectable()
export class CashCloseService {
  private readonly logger = new Logger(CashCloseService.name);

  constructor(
    @InjectRepository(CashCloseRecord)
    private readonly closeRepo: Repository<CashCloseRecord>,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(Expense)
    private readonly expenseRepo: Repository<Expense>,
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly resolver: MoneyPlaceResolver,
    private readonly ledgerService: LedgerService,
    private readonly moneyPlaces: MoneyPlacesService,
  ) {}

  async get(query: CashCloseQuery, user: AuthUser) {
    if (query.date) assertCalendarDay(query.date);
    const companyId = this.tenantService.requireCompanyId();
    return this.dataSource.transaction(async (manager) => {
      // Ishdan ketgan kassirning kassasi tanlovdan yo'qolmasin — umumiy bo'ladi.
      await this.resolver.releaseOrphanedDrawers(manager, companyId);
      return this.build(manager, companyId, query, user);
    });
  }

  async save(input: SaveCashCloseInput, user: AuthUser) {
    assertDayStarted(input.date);
    const companyId = this.tenantService.requireCompanyId();
    const counted = Number(input.countedCash);
    if (!Number.isFinite(counted) || counted < 0) {
      throw new BadRequestException("Sanab topilgan summa noto'g'ri");
    }
    const result = await this.dataSource.transaction(async (manager) => {
      const place = await this.resolvePlace(manager, companyId, input.placeId, user);
      if (place.kind !== MoneyPlaceKind.CASH_DRAWER) {
        throw new BadRequestException(
          'Rahbar kassasi kunlik yopilmaydi — yopish faqat tsexdagi kassalar uchun',
        );
      }
      // Kunni pulni ushlab turgan odam yopadi: sexdagi umumiy kassani —
      // KASSIR (0-qoida), rahbar faqat ko'radi va qayta ochadi.
      if (!canManagePlace(place, user) || isCashierHeld(place, user)) {
        throw new ForbiddenException(
          'Bu kassani uni ushlab turgan kassir yopadi — siz faqat ko‘ra olasiz',
        );
      }
      const main = await this.mainPlaceId(manager, companyId);
      // Ikki kishi bir vaqtda yopsa farq ikki marta yozilmasin. Qulf — KASSA
      // bo'yicha: kunlar zanjir, yonma-yon ikki kun ham navbat bilan yopiladi.
      await this.lockPlace(manager, companyId, place.id);
      let record = await this.findRecord(manager, companyId, input.date, place.id, main, true);
      if (record?.closedAt) {
        throw new BadRequestException('Bu kun allaqachon yopilgan. Avval qayta oching.');
      }
      // Kunlar ZANJIR: har kun avvalgi kun sanalgan puldan boshlanadi. Keyingi
      // kun yopilgan bo'lsa, oldingisini yopish uning «kun boshidagi pul»ini
      // siljitib, yopilgan kunlarning farqini yolg'on qilardi.
      const later = input.close
        ? await this.laterClosedDate(manager, companyId, input.date, place.id, main)
        : null;
      if (later) {
        throw new BadRequestException(
          `Undan keyingi kun (${uzDate(later)}) allaqachon yopilgan — kunlar ketma-ket yopiladi`,
        );
      }
      if (!record) {
        record = manager.create(CashCloseRecord, { companyId, businessDate: input.date });
      }
      record.placeId = place.id;
      record.countedCash = counted.toFixed(2);
      record.note = input.note?.trim() || null;

      if (input.close) {
        // Kassadan berilishi kutilayotgan chiqim bor: yopilsa pul chiqqan-
        // chiqmagani noaniq qolib, farq kassirga yozilardi. Avval hal qilinadi.
        const waiting = await this.cashAckCount(manager, companyId, place.id, input.date);
        if (waiting) {
          throw new BadRequestException(
            `${waiting} ta chiqim kassadan berilishini kutmoqda — avval har biriga «Pul berildi» yoki «Rad etish» ni bosing`,
          );
        }
        const snap = await this.build(manager, companyId, { date: input.date, placeId: place.id }, user);
        const expected = Number(snap.netCashExpected);
        record.expectedCash = expected.toFixed(2);
        record.openingBalance = snap.openingBalance;
        record.cashIn = snap.cashIn;
        record.expensesTotal = snap.expensesTotal;
        record.salaryPaid = snap.salaryPaid;
        record.difference = (counted - expected).toFixed(2);
        // Farq bilan yopilganda SABAB majburiy: aks holda keyin «nega kam
        // chiqdi?» degan savolga javob qolmaydi. Qaror serverda — mijoz
        // tekshiruvi aylanib o'tilsa ham izohsiz kamomad yozilmaydi.
        if (Math.abs(counted - expected) >= CENT && !record.note) {
          throw new BadRequestException(
            'Sanalgan pul hisob bilan mos emas — farq sababini izohga yozing',
          );
        }
        record.closedAt = new Date();
        record.closedById = user.userId;
      }
      const saved = await manager.save(CashCloseRecord, record);
      if (input.close) {
        // Farq daftarga — AYNAN shu kassaga; ertangi kun sanalgan puldan.
        await this.ledgerService.postSource(manager, LedgerService.deriveFromCashClose(saved), {
          companyId,
          createdById: user.userId,
        });
      }
      return {
        recordId: saved.id,
        placeId: place.id,
        difference: input.close ? Number(saved.difference ?? 0) : 0,
        note: saved.note,
      };
    });

    // Farq bilan yopildi — rahbarlarga xabar (tranzaksiyadan keyin). Kun
    // allaqachon yopildi: xabar yetmasa ham kassir xato ko'rmasin.
    try {
      await this.moneyPlaces.notifyCashCloseDifference(
        { placeId: result.placeId, date: input.date, difference: result.difference, note: result.note },
        user,
      );
    } catch (err) {
      this.logger.error(`Kassa farqi xabari yuborilmadi (${result.placeId}): ${String(err)}`);
    }

    // Yopish pul TOPSHIRMAYDI va bu ataylab: yopish — pulni sanab hisobni
    // tasdiqlash, topshirish — pulni boshqa odamga berish. Ilgari ikkalasi
    // bitta tugmada edi va kun qayta ochilganda topshirish bekor bo'lar yoki
    // qabul qilingan bo'lsa qayta yopishda yana topshirilardi — foydalanuvchi
    // buni «nomuvofiqlik» deb ko'rsatgan. Topshirish — alohida «Pul topshirish».
    return this.dataSource.transaction((manager) =>
      this.build(manager, companyId, { date: input.date, placeId: result.placeId }, user),
    );
  }

  async reopen(date: string, placeId: string | undefined, user: AuthUser) {
    if (user.role !== UserRole.COMPANY_ADMIN) {
      throw new ForbiddenException('Kassani qayta ochish faqat rahbar uchun');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestException("Sana YYYY-MM-DD formatida bo'lishi kerak");
    }
    assertCalendarDay(date);
    const companyId = this.tenantService.requireCompanyId();
    return this.dataSource.transaction(async (manager) => {
      const place = await this.resolvePlace(manager, companyId, placeId, user);
      const main = await this.mainPlaceId(manager, companyId);
      await this.lockPlace(manager, companyId, place.id);
      const record = await this.findRecord(manager, companyId, date, place.id, main, true);
      if (!record) throw new BadRequestException('Bu kun uchun yozuv topilmadi');
      if (!record.closedAt) throw new BadRequestException('Bu kun hali yopilmagan');
      // Faqat OXIRGI yopilgan kun qayta ochiladi: oldingi kunning sanog'i
      // o'zgarsa, keyingi yopilgan kunlarning hisobi siljib, yolg'on bo'lardi.
      const later = await this.laterClosedDate(manager, companyId, date, place.id, main);
      if (later) {
        throw new BadRequestException(
          `Faqat oxirgi yopilgan kun qayta ochiladi — avval ${uzDate(later)} kunini oching`,
        );
      }
      record.closedAt = null;
      record.closedById = null;
      // Qayta ochilgan kun YANGIDAN sanaladi: eski sanoq endi boshqa hisob
      // bilan solishtirilib, yolg'on farq ko'rsatardi.
      record.countedCash = null;
      record.expectedCash = null;
      record.cashIn = null;
      record.expensesTotal = null;
      record.salaryPaid = null;
      record.difference = null;
      // Qayta ochish faqat YOPISHNI bekor qiladi (farq yozuvi teskari).
      // Topshirishlar — mustaqil pul harakati, ularga tegilmaydi.
      await manager.save(CashCloseRecord, record);
      // Tuzatishlar endi ODDIY yozuv: kun ochiq, qayta sanaladi — kechroq
      // yozilgan chiqim/oylik naqddan chiqadi, bekor qilingan chiqimning puli
      // kassaga qaytadi. Aks holda qayta sanoqda o'sha kamomad yana chiqardi.
      for (const e of await manager.find(Expense, { where: { cashCloseId: record.id } })) {
        e.cashCloseId = null;
        await manager.save(e);
        await this.ledgerService.resyncExpense(manager, e, user.userId);
      }
      for (const e of await manager.find(Expense, { where: { voidedCloseId: record.id } })) {
        e.voidedCloseId = null;
        await manager.save(e);
        await this.ledgerService.resyncExpense(manager, e, user.userId);
      }
      for (const p of await manager.find(EmployeePayment, { where: { cashCloseId: record.id } })) {
        p.cashCloseId = null;
        await manager.save(p);
        await this.ledgerService.resyncEmployeePayment(manager, p, user.userId);
      }
      await this.ledgerService.reverseByRef(manager, LedgerRefType.CASH_CLOSE, record.id, {
        companyId,
        createdById: user.userId,
        occurredAt: cashCloseOccurredAt(date),
        entryType: LedgerEntryType.CASH_DIFFERENCE,
        note: 'Kassa qayta ochildi — farq bekor qilindi',
      });
      await this.moneyPlaces.openingBackToCash(manager, record.id, user.userId);
      return this.build(manager, companyId, { date, placeId: place.id }, user);
    });
  }

  // ---------------------------------------------------------------------------

  private async build(
    manager: EntityManager,
    companyId: string,
    query: CashCloseQuery,
    user: AuthUser,
  ) {
    const range = resolveDateRange(
      query.date
        ? { period: DateRangePeriod.CUSTOM, dateFrom: query.date, dateTo: query.date }
        : { period: DateRangePeriod.TODAY },
    )!;
    const date = new Date(range.from.getTime() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const place = await this.resolvePlace(manager, companyId, query.placeId, user);
    if (!canSeePlaceBalance(place, user)) {
      throw new ForbiddenException('Bu kassani ko‘rish huquqingiz yo‘q');
    }
    const main = await this.mainPlaceId(manager, companyId);
    const isMain = place.id === main;

    // Shu kassaning naqd qatorlari (joysiz eskilari — «Asosiy kassa»).
    const placeScope = (qb: { andWhere: (w: Brackets) => unknown }) =>
      qb.andWhere(
        new Brackets((w) => {
          w.where('l.place_id = :placeId', { placeId: place.id });
          if (isMain) w.orWhere('l.place_id IS NULL');
        }),
      );

    const openingQb = manager
      .createQueryBuilder(LedgerEntry, 'l')
      .select('COALESCE(SUM(CAST(l.debit AS DECIMAL) - CAST(l.credit AS DECIMAL)), 0)', 'bal')
      .where('l.company_id = :companyId', { companyId })
      .andWhere('l.account = :cash', { cash: LedgerAccount.CASH })
      .andWhere('l.occurred_at < :from', { from: range.from });
    placeScope(openingQb);
    const opening = Number((await openingQb.getRawOne<{ bal: string }>())?.bal ?? 0);

    // Kun ichidagi qatorlar manba bo'yicha SOF (tahrir/qaytarish teskari
    // yozuvlari o'zaro yeyiladi). Kassa farqi — yopishning o'zi, hisobga
    // kirmaydi.
    const dayQb = manager
      .createQueryBuilder(LedgerEntry, 'l')
      .select('l.ref_type', 'refType')
      .addSelect('l.ref_id', 'refId')
      .addSelect('l.entry_type', 'entryType')
      .addSelect('SUM(CAST(l.debit AS DECIMAL) - CAST(l.credit AS DECIMAL))', 'net')
      .where('l.company_id = :companyId', { companyId })
      .andWhere('l.account = :cash', { cash: LedgerAccount.CASH })
      .andWhere('l.occurred_at BETWEEN :from AND :to', { from: range.from, to: range.to })
      .andWhere('l.ref_type != :close', { close: LedgerRefType.CASH_CLOSE })
      .groupBy('l.ref_type')
      .addGroupBy('l.ref_id')
      .addGroupBy('l.entry_type');
    placeScope(dayQb);
    const rawDay = await dayQb.getRawMany<{
      refType: LedgerRefType;
      refId: string | null;
      entryType: LedgerEntryType;
      net: string;
    }>();
    // entry_type bo'yicha emas, MANBA bo'yicha birlashtiramiz (teskari
    // yozuv `manual` turi bilan keladi).
    const byRef = new Map<string, { refType: LedgerRefType; refId: string | null; encash: boolean; net: number }>();
    for (const r of rawDay) {
      const encash = r.entryType === LedgerEntryType.ENCASHMENT;
      const key = encash ? `enc:${r.refId ?? Math.random()}` : `${r.refType}:${r.refId}`;
      const cur = byRef.get(key) ?? { refType: r.refType, refId: r.refId, encash, net: 0 };
      cur.net += Number(r.net);
      byRef.set(key, cur);
    }
    // Boshlang'ich qoldiq kun ichida kiritilgan bo'lsa ham — bu KIRIM emas,
    // «kun boshidagi pul»: formulada o'sha qatorga qo'shiladi.
    const openingToday = [...byRef.values()]
      .filter((r) => r.refType === LedgerRefType.MONEY_PLACE)
      .reduce((s, r) => s + r.net, 0);
    const rows = [...byRef.values()].filter(
      (r) => Math.abs(r.net) >= CENT && r.refType !== LedgerRefType.MONEY_PLACE,
    );
    const sumOf = (pick: (r: (typeof rows)[number]) => boolean, sign: 1 | -1) =>
      rows.filter(pick).reduce((s, r) => s + Math.max(0, sign * r.net), 0);

    const isPay = (r: (typeof rows)[number]) => r.refType === LedgerRefType.PAYMENT;
    const isExp = (r: (typeof rows)[number]) => r.refType === LedgerRefType.EXPENSE;
    const isSal = (r: (typeof rows)[number]) => r.refType === LedgerRefType.EMPLOYEE_PAYMENT;
    const isTr = (r: (typeof rows)[number]) => r.refType === LedgerRefType.MONEY_TRANSFER || r.encash;
    // Rahbar olgan / kiritgan pul — xarajat ham, kirim ham emas: alohida qator.
    const isOwner = (r: (typeof rows)[number]) => r.refType === LedgerRefType.OWNER_MOVEMENT;

    const cashIn = sumOf(isPay, 1);
    const refunds = sumOf(isPay, -1);
    const expensesTotal = sumOf(isExp, -1) - sumOf(isExp, 1);
    const salaryPaid = sumOf(isSal, -1) - sumOf(isSal, 1);
    const transfersIn = sumOf(isTr, 1);
    const transfersOut = sumOf(isTr, -1);
    const ownerIn = sumOf(isOwner, 1);
    const ownerOut = sumOf(isOwner, -1);
    // Smena topshirishdagi sanoq farqi (kassa-model.md, 6-qoida) — kun
    // ICHIDAGI harakat: kun yopishdagi farqdan farqli, hisobga kiradi
    // (shundan keyin daftar sanalgan pulga teng).
    const isShift = (r: (typeof rows)[number]) => r.refType === LedgerRefType.CASH_SHIFT;
    const shiftDiff = rows.filter(isShift).reduce((s, r) => s + r.net, 0);
    const other = rows
      .filter(
        (r) => !isPay(r) && !isExp(r) && !isSal(r) && !isTr(r) && !isOwner(r) && !isShift(r),
      )
      .reduce((s, r) => s + r.net, 0);
    const byPerson = await this.byPerson(manager, companyId, range, placeScope);
    // «Kassadan berilishi kutilmoqda» chiqimlar — pul hali BERILMAGAN
    // (beruvchi «Pul berildi» demagan), shuning uchun hisobdan ayirilmaydi.
    // Kun ular hal qilinmaguncha yopilmaydi (`save`) — aks holda bergan, lekin
    // tasdiqlamagan pul kamomad bo'lib chiqardi (kassa-model.md, 2-qoida).
    const pendingExpenses = await this.pendingCashExpenses(manager, companyId, place.id, range.to);
    const pendingTotal = pendingExpenses.reduce((s, e) => s + Number(e.amount), 0);
    const netCashExpected = opening + openingToday + rows.reduce((s, r) => s + r.net, 0);

    const shared = await this.resolver.sharedOwnerCash(manager, companyId);
    const ids = (pick: (r: (typeof rows)[number]) => boolean) =>
      rows.filter(pick).map((r) => r.refId).filter((x): x is string => !!x);

    const [payments, expenses, salaryPayments, transfers, record, laterClosed, companyWide, places] =
      await Promise.all([
        this.loadPayments(manager, ids(isPay)),
        this.loadExpenses(manager, ids(isExp)),
        this.loadSalary(manager, ids(isSal)),
        this.loadTransfers(manager, ids((r) => r.refType === LedgerRefType.MONEY_TRANSFER), place.id, shared),
        this.findRecord(manager, companyId, date, place.id, main, false),
        this.laterClosedDate(manager, companyId, date, place.id, main),
        this.companyWide(companyId, range),
        this.selectablePlaces(manager, companyId, user, shared),
      ]);

    // Yopishda topshirilgan pul — holati bilan (qabul kutilmoqda / qabul qilindi).
    // Xodim (haydovchi va h.k.) yig'ib, kassada TASDIQLANGAN pul — «Naqd
    // kirim» ichida alohida ko'rsatiladi: aks holda kassir haydovchidan olgan
    // pul qayerga tushganini kun hisobidan topa olmasdi.
    const fromStaff = new Set(payments.filter((p) => p.fromStaff).map((p) => p.id));
    const staffCashIn = rows
      .filter((r) => isPay(r) && r.refId && fromStaff.has(r.refId))
      .reduce((s, r) => s + Math.max(0, r.net), 0);

    // Shu kamomad uchun yozilgan jarimalar (bekor qilinmaganlari).
    const penaltyTotal = record
      ? ((await this.penaltyTotals(manager, [record.id])).get(record.id) ?? 0)
      : 0;

    const corr = record?.closedAt
      ? (await this.correctionsFor(manager, [record.id])).get(record.id)
      : undefined;
    const handover = record?.handoverTransferId
      ? await manager.findOne(MoneyTransfer, {
          where: { id: record.handoverTransferId },
          relations: ['toPlace', 'toPlace.user'],
        })
      : null;

    return {
      date,
      from: range.from,
      to: range.to,
      place: { id: place.id, kind: place.kind, userId: place.userId, userName: placeUserName(place, shared) },
      // Kunni pulni ushlab turgan KASSIR yopadi (0-qoida): rahbar sexdagi
      // umumiy kassani faqat ko'radi va qayta ocha oladi.
      canClose:
        place.kind === MoneyPlaceKind.CASH_DRAWER &&
        canManagePlace(place, user) &&
        !isCashierHeld(place, user),
      canSendFrom: canManagePlace(place, user) && !isCashierHeld(place, user),
      // Keyingi yopilgan kun (bo'lsa): bu kunni na yopib, na qayta ochib
      // bo'ladi — kunlar zanjirini buzmaslik uchun.
      laterClosedDate: laterClosed,
      canReopen: user.role === UserRole.COMPANY_ADMIN && !!record?.closedAt && !laterClosed,
      places,
      ...companyWide,
      openingBalance: (opening + openingToday).toFixed(2),
      cashIn: cashIn.toFixed(2),
      staffCashIn: staffCashIn.toFixed(2),
      refunds: refunds.toFixed(2),
      expensesTotal: expensesTotal.toFixed(2),
      salaryPaid: salaryPaid.toFixed(2),
      transfersIn: transfersIn.toFixed(2),
      transfersOut: transfersOut.toFixed(2),
      ownerIn: ownerIn.toFixed(2),
      ownerOut: ownerOut.toFixed(2),
      // Smena topshirishlardagi sof farq (kamomad manfiy).
      shiftDiff: shiftDiff.toFixed(2),
      // «Kim qancha»: har xodim shu kassaga qabul qilgan va undan bergan pul.
      byPerson,
      // Kunni yopishdan oldin hal qilinishi kerak: «Pul berildi» / «Berilmadi».
      cashAckCount: pendingExpenses.length,
      pendingExpenses: {
        count: pendingExpenses.length,
        total: pendingTotal.toFixed(2),
        items: pendingExpenses,
      },
      otherNet: other.toFixed(2),
      // Eski mijozlar uchun: kassadan sof chiqib ketgan o'tkazma.
      encashmentTotal: (transfersOut - transfersIn).toFixed(2),
      netCashExpected: netCashExpected.toFixed(2),
      payments,
      expenses,
      salaryPayments,
      transfers,
      record: record
        ? {
            id: record.id,
            // Qayta ochilgan kunda sanoq yo'q — `null`, «0.00» emas (aks holda
            // forma «0 so'm sanaldi» deb to'ldirilardi).
            countedCash: record.countedCash != null ? Number(record.countedCash).toFixed(2) : null,
            openingBalance: record.openingBalance != null ? Number(record.openingBalance).toFixed(2) : null,
            expectedCash: record.expectedCash != null ? Number(record.expectedCash).toFixed(2) : null,
            cashIn: record.cashIn != null ? Number(record.cashIn).toFixed(2) : null,
            expensesTotal: record.expensesTotal != null ? Number(record.expensesTotal).toFixed(2) : null,
            salaryPaid: record.salaryPaid != null ? Number(record.salaryPaid).toFixed(2) : null,
            difference: record.difference != null ? Number(record.difference).toFixed(2) : null,
            note: record.note,
            closedAt: record.closedAt,
            closedByName: record.closedBy?.fullName ?? null,
            closedById: record.closedById,
            closedByRole: record.closedBy?.role ?? null,
            penaltyTotal: penaltyTotal.toFixed(2),
            // «Yopilgan kunni tuzatish»: farqning qancha qismi keyin izohlandi.
            corrections: {
              out: (corr?.out ?? 0).toFixed(2),
              in: (corr?.in ?? 0).toFixed(2),
              remaining: (Number(record.difference ?? 0) + (corr?.out ?? 0) - (corr?.in ?? 0)).toFixed(2),
              items: corr?.items ?? [],
            },
            handover: handover
              ? {
                  amount: Number(handover.amount).toFixed(2),
                  status: handover.status,
                  to: {
                    id: handover.toPlaceId,
                    kind: handover.toPlace.kind,
                    name: handover.toPlace.name,
                    userName: placeUserName(handover.toPlace, shared),
                  },
                }
              : null,
            isClosed: !!record.closedAt,
          }
        : null,
    };
  }

  /**
   * Yopishlar TARIXI: har kun × kassa bir qator — bo'lishi kerak, sanalgan,
   * farq, kim yopdi, undirilgan jarima. Foydalanuvchi: «qaysi kunda kamomad
   * chiqqanini tahlil qilib bo'lmaydi» — ilgari har kunni bittalab ochish
   * kerak edi.
   *
   * Yopilmagan kunlar ham qaytadi (kassada harakat bo'lgan, lekin yopilmagan):
   * faqat SEXDAGI kassalar va faqat O'TGAN kunlar uchun — bugun hali
   * yopilmagani normal, rahbar esa o'z cho'ntagini kunlik yopmaydi.
   */
  async history(query: { from?: string; to?: string; placeId?: string }, user: AuthUser) {
    if (query.from) assertCalendarDay(query.from);
    if (query.to) assertCalendarDay(query.to);
    const companyId = this.tenantService.requireCompanyId();
    const manager = this.dataSource.manager;
    const today = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const to = query.to && query.to <= today ? query.to : today;
    const from = query.from && query.from <= to ? query.from : `${to.slice(0, 8)}01`;

    const main = await this.mainPlaceId(manager, companyId);
    const shared = await this.resolver.sharedOwnerCash(manager, companyId);
    const all = await manager.find(MoneyPlace, { where: { companyId }, relations: ['user'] });
    const visible = all.filter(
      (p) =>
        (p.kind === MoneyPlaceKind.CASH_DRAWER || p.kind === MoneyPlaceKind.OWNER_CASH) &&
        canSeePlaceBalance(p, user) &&
        (!query.placeId || p.id === query.placeId),
    );
    const byId = new Map(visible.map((p) => [p.id, p]));
    if (!visible.length) {
      return { from, to, rows: [], totals: { shortage: '0.00', surplus: '0.00', penalized: '0.00', closedDays: 0, unclosedDays: 0 } };
    }

    const records = await manager
      .createQueryBuilder(CashCloseRecord, 'r')
      .leftJoinAndSelect('r.closedBy', 'cb')
      .where('r.company_id = :companyId', { companyId })
      .andWhere('r.closed_at IS NOT NULL')
      .andWhere('r.business_date BETWEEN :from AND :to', { from, to })
      // `take` + join'da TypeORM ustun emas, XOSSA nomini talab qiladi.
      .orderBy('r.businessDate', 'DESC')
      .take(500)
      .getMany();
    const closed = records
      .map((r) => ({ r, place: byId.get(r.placeId ?? main) }))
      .filter((x): x is { r: CashCloseRecord; place: MoneyPlace } => !!x.place);
    const penalties = await this.penaltyTotals(manager, closed.map((x) => x.r.id));
    const corrections = await this.correctionsFor(manager, closed.map((x) => x.r.id));
    const closedKeys = new Set(closed.map((x) => `${x.place.id}:${dateKey(x.r.businessDate)}`));

    // Harakat bo'lgan, lekin yopilmagan kunlar (sexdagi kassalar, o'tgan kunlar).
    const drawers = visible.filter((p) => p.kind === MoneyPlaceKind.CASH_DRAWER);
    const active = drawers.length
      ? await manager
          .createQueryBuilder(LedgerEntry, 'l')
          .select('COALESCE(l.place_id, :main)', 'placeId')
          .addSelect(`TO_CHAR(l.occurred_at + interval '5 hours', 'YYYY-MM-DD')`, 'day')
          .where('l.company_id = :companyId', { companyId })
          .andWhere('l.account = :cash', { cash: LedgerAccount.CASH })
          .andWhere('l.ref_type NOT IN (:...skip)', {
            skip: [LedgerRefType.CASH_CLOSE, LedgerRefType.MONEY_PLACE],
          })
          .andWhere(`l.occurred_at + interval '5 hours' >= :from::date`, { from })
          .andWhere(`l.occurred_at + interval '5 hours' < :today::date`, { today })
          .andWhere(`l.occurred_at + interval '5 hours' < (:to::date + interval '1 day')`, { to })
          .setParameter('main', main)
          .groupBy('1')
          .addGroupBy('2')
          .getRawMany<{ placeId: string; day: string }>()
      : [];
    const unclosed = active
      .filter((a) => drawers.some((p) => p.id === a.placeId))
      .filter((a) => !closedKeys.has(`${a.placeId}:${a.day}`));

    const ref = (p: MoneyPlace) => ({
      id: p.id,
      kind: p.kind,
      name: p.name,
      userName: placeUserName(p, shared),
    });
    let shortage = 0;
    let surplus = 0;
    let penalized = 0;
    const rows = [
      ...closed.map(({ r, place }) => {
        const diff = Number(r.difference ?? 0);
        const penalty = penalties.get(r.id) ?? 0;
        if (diff < 0) shortage -= diff;
        else surplus += diff;
        penalized += penalty;
        return {
          id: r.id as string | null,
          date: dateKey(r.businessDate),
          status: 'closed' as 'closed' | 'unclosed',
          place: ref(place),
          expected: r.expectedCash != null ? Number(r.expectedCash).toFixed(2) : null,
          counted: Number(r.countedCash).toFixed(2) as string | null,
          difference: diff.toFixed(2) as string | null,
          note: r.note,
          closedAt: r.closedAt as Date | null,
          closedByName: r.closedBy?.fullName ?? null,
          penaltyTotal: penalty.toFixed(2),
          // Farqning keyin izohlanmay qolgani (tuzatishlardan keyin).
          remaining: (diff + (corrections.get(r.id)?.out ?? 0) - (corrections.get(r.id)?.in ?? 0)).toFixed(2) as string | null,
        };
      }),
      ...unclosed.map((u) => ({
        id: null,
        date: u.day,
        status: 'unclosed' as 'closed' | 'unclosed',
        place: ref(byId.get(u.placeId)!),
        expected: null,
        counted: null,
        difference: null,
        note: null,
        closedAt: null,
        closedByName: null,
        penaltyTotal: '0.00',
        remaining: null as string | null,
      })),
    ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

    return {
      from,
      to,
      rows,
      totals: {
        shortage: shortage.toFixed(2),
        surplus: surplus.toFixed(2),
        penalized: penalized.toFixed(2),
        closedDays: closed.length,
        unclosedDays: unclosed.length,
      },
    };
  }

  /**
   * Shu kassaning undan keyingi ENG OXIRGI yopilgan kuni (yo'q bo'lsa `null`).
   * Eng oxirgisi — qayta ochishni aynan o'sha kundan boshlash kerak.
   */
  private async laterClosedDate(
    manager: EntityManager,
    companyId: string,
    date: string,
    placeId: string,
    mainId: string,
  ): Promise<string | null> {
    const row = await manager
      .createQueryBuilder(CashCloseRecord, 'r')
      .select('r.business_date', 'd')
      .where('r.company_id = :companyId', { companyId })
      .andWhere('r.closed_at IS NOT NULL')
      .andWhere('r.business_date > :date', { date })
      .andWhere(
        new Brackets((w) => {
          w.where('r.place_id = :placeId', { placeId });
          if (placeId === mainId) w.orWhere('r.place_id IS NULL');
        }),
      )
      .orderBy('r.business_date', 'DESC')
      .limit(1)
      .getRawOne<{ d: string | Date }>();
    return row ? dateKey(row.d) : null;
  }

  /**
   * Shu kassadan «kassadan berilishi kutilmoqda» chiqimlar — kun oxirigacha
   * (oldingi kunlardagisi ham). Manbasi bo'sh eski yozuvda kassa yozgan
   * odamdan aniqlanadi — tasdiqda ham shu qoida (`ExpensesService.fillCashSource`).
   */
  private async pendingCashExpenses(
    manager: EntityManager,
    companyId: string,
    placeId: string,
    to: Date,
  ) {
    const rows = await manager
      .createQueryBuilder(Expense, 'e')
      .leftJoinAndSelect('e.createdBy', 'u')
      .where('e.company_id = :companyId', { companyId })
      .andWhere('e.status = :st', { st: ExpenseStatus.PENDING })
      .andWhere('e.category != :salary', { salary: ExpenseCategory.SALARY })
      .andWhere('(e.paid_by IS NULL OR e.paid_by = :companyCash)', {
        companyCash: ExpensePaidBy.COMPANY_CASH,
      })
      .andWhere('e.spent_at <= :to', { to })
      .andWhere('(e.source_place_id = :placeId OR e.source_place_id IS NULL)', { placeId })
      // `take` + join'da TypeORM ustun emas, XOSSA nomini talab qiladi
      // (`e.spent_at` bilan so'rov yiqilib, butun sahifa ochilmasdi).
      .orderBy('e.spentAt', 'DESC')
      .take(200)
      .getMany();
    const actorPlace = new Map<string, string>();
    const out: {
      id: string;
      amount: string;
      category: string;
      note: string | null;
      spentAt: Date;
      createdByName: string | null;
    }[] = [];
    for (const e of rows) {
      let at = e.sourcePlaceId;
      if (!at) {
        const key = e.createdById ?? '';
        if (!actorPlace.has(key)) {
          actorPlace.set(key, await this.resolver.defaultSpendPlace(manager, companyId, e.createdById));
        }
        at = actorPlace.get(key)!;
      }
      if (at !== placeId) continue;
      out.push({
        id: e.id,
        amount: Number(e.amount).toFixed(2),
        category: e.category,
        note: e.note,
        spentAt: e.spentAt,
        createdByName: e.createdBy?.fullName ?? null,
      });
    }
    return out;
  }

  /**
   * «Yopilgan kunni tuzatish» yozuvlari (4-qoida) — har yopish bo'yicha:
   * kechroq yozilgan chiqim/oylik (kamomadni izohlaydi, `out`) va keyin
   * «Xato yozuv» deb bekor qilingan chiqim (ortiqchani izohlaydi, `in`).
   * Naqdga hech biri tegmaydi; qolgan (izohlanmagan) farq = farq + out − in.
   */
  private async correctionsFor(manager: EntityManager, closeIds: string[]) {
    const out = new Map<
      string,
      {
        out: number;
        in: number;
        items: { kind: 'expense' | 'salary' | 'void' | 'opening'; id: string; amount: string; label: string | null; note: string | null }[];
      }
    >();
    if (!closeIds.length) return out;
    const get = (id: string) => {
      if (!out.has(id)) out.set(id, { out: 0, in: 0, items: [] });
      return out.get(id)!;
    };
    const missing = await manager.find(Expense, {
      where: { cashCloseId: In(closeIds), status: ExpenseStatus.APPROVED },
    });
    for (const e of missing) {
      const c = get(e.cashCloseId!);
      c.out += Number(e.amount);
      c.items.push({ kind: 'expense', id: e.id, amount: Number(e.amount).toFixed(2), label: e.category, note: e.note });
    }
    const voided = await manager.find(Expense, { where: { voidedCloseId: In(closeIds) } });
    for (const e of voided) {
      const c = get(e.voidedCloseId!);
      c.in += Number(e.amount);
      c.items.push({ kind: 'void', id: e.id, amount: Number(e.amount).toFixed(2), label: e.category, note: e.rejectReason });
    }
    const salary = await manager.find(EmployeePayment, {
      where: { cashCloseId: In(closeIds) },
      relations: ['worker'],
    });
    for (const p of salary) {
      const c = get(p.cashCloseId!);
      c.out += Number(p.amount);
      c.items.push({ kind: 'salary', id: p.id, amount: Number(p.amount).toFixed(2), label: p.worker?.fullName ?? null, note: p.note });
    }
    // Sanoqdan keyin kiritilgan boshlang'ich pul: o'sha kunning ortiqchasi shu.
    const openings = await manager.find(MoneyPlace, { where: { openingCloseId: In(closeIds) } });
    for (const p of openings) {
      const c = get(p.openingCloseId!);
      c.in += Number(p.openingCloseAmount);
      c.items.push({ kind: 'opening', id: p.id, amount: Number(p.openingCloseAmount).toFixed(2), label: null, note: null });
    }
    return out;
  }

  /** Shu kassa kunini yopishni to'sadigan «kassadan berilishi kutilmoqda» chiqimlar soni. */
  private async cashAckCount(
    manager: EntityManager,
    companyId: string,
    placeId: string,
    date: string,
  ): Promise<number> {
    const range = resolveDateRange({
      period: DateRangePeriod.CUSTOM,
      dateFrom: date,
      dateTo: date,
    })!;
    return (await this.pendingCashExpenses(manager, companyId, placeId, range.to)).length;
  }

  /**
   * «Kim qancha» — bitta qutida bir nechta kassir ishlaganda har biri shu
   * kassaga QABUL QILGAN va undan BERGAN pul (to'lov, chiqim, oylik).
   * Manba — daftar: har harakatning birinchi yozuvini kim yozgan bo'lsa
   * (to'lovni tasdiqlagan, pulni bergan kassir) — o'sha. Manba bo'yicha sof,
   * shuning uchun tuzatish ikki marta sanalmaydi. O'tkazma va rahbar puli
   * bu yerda yo'q — ular kun hisobida qarshi tomoni bilan turibdi.
   */
  private async byPerson(
    manager: EntityManager,
    companyId: string,
    range: { from: Date; to: Date },
    placeScope: (qb: { andWhere: (w: Brackets) => unknown }) => unknown,
  ) {
    const qb = manager
      .createQueryBuilder(LedgerEntry, 'l')
      .select('l.ref_type', 'refType')
      .addSelect('l.ref_id', 'refId')
      .addSelect('(ARRAY_AGG(l.created_by_id ORDER BY l.created_at ASC))[1]', 'actorId')
      .addSelect('SUM(CAST(l.debit AS DECIMAL) - CAST(l.credit AS DECIMAL))', 'net')
      .where('l.company_id = :companyId', { companyId })
      .andWhere('l.account = :cash', { cash: LedgerAccount.CASH })
      .andWhere('l.occurred_at BETWEEN :from AND :to', { from: range.from, to: range.to })
      .andWhere('l.ref_type IN (:...refs)', {
        refs: [LedgerRefType.PAYMENT, LedgerRefType.EXPENSE, LedgerRefType.EMPLOYEE_PAYMENT],
      })
      .groupBy('l.ref_type')
      .addGroupBy('l.ref_id');
    placeScope(qb);
    const raw = await qb.getRawMany<{ actorId: string | null; net: string }>();
    const totals = new Map<string, { cashIn: number; cashOut: number; count: number }>();
    for (const r of raw) {
      const net = Number(r.net);
      if (Math.abs(net) < CENT) continue;
      const key = r.actorId ?? '';
      const cur = totals.get(key) ?? { cashIn: 0, cashOut: 0, count: 0 };
      if (net > 0) cur.cashIn += net;
      else cur.cashOut -= net;
      cur.count += 1;
      totals.set(key, cur);
    }
    const ids = [...totals.keys()].filter(Boolean);
    const users = ids.length
      ? await manager.find(User, {
          where: { id: In(ids) },
          select: { id: true, fullName: true, role: true },
        })
      : [];
    const byId = new Map(users.map((u) => [u.id, u]));
    return [...totals.entries()]
      .map(([id, v]) => ({
        userId: id || null,
        name: byId.get(id)?.fullName ?? null,
        role: byId.get(id)?.role ?? null,
        cashIn: v.cashIn.toFixed(2),
        cashOut: v.cashOut.toFixed(2),
        count: v.count,
      }))
      .sort((a, b) => Number(b.cashIn) + Number(b.cashOut) - Number(a.cashIn) - Number(a.cashOut));
  }

  /** Yopishga bog'langan, bekor qilinmagan jarimalar yig'indisi. */
  private async penaltyTotals(manager: EntityManager, ids: string[]) {
    const out = new Map<string, number>();
    if (!ids.length) return out;
    const rows = await manager
      .createQueryBuilder(PayrollAdjustment, 'a')
      .select('a.cash_close_id', 'id')
      .addSelect('COALESCE(SUM(CAST(a.amount AS DECIMAL)), 0)', 'total')
      .where('a.cash_close_id IN (:...ids)', { ids })
      .andWhere('a.type = :penalty', { penalty: PayrollAdjustmentType.PENALTY })
      .andWhere('a.cancelled_at IS NULL')
      .groupBy('a.cash_close_id')
      .getRawMany<{ id: string; total: string }>();
    for (const r of rows) out.set(r.id, Number(r.total));
    return out;
  }

  /** Tanlangan kassa; berilmasa — so'rovchining o'z kassasi. */
  private async resolvePlace(
    manager: EntityManager,
    companyId: string,
    placeId: string | undefined,
    user: AuthUser,
  ) {
    // Kunlik yopish — SEXDAGI kassaning ishi. Rahbar sahifani ochganda o'z
    // cho'ntagi («Rahbar kassasi») emas, sexdagi kassa ochiladi: rahbarning
    // o'z pulida hisobot beradigan ikkinchi odam yo'q, «kamomad» va
    // «javobgarlikka yozish» u yerda ma'nosiz.
    let id = placeId;
    if (!id) {
      const own = await this.resolver.placeForActor(manager, companyId, user.userId);
      const ownPlace = await manager.findOne(MoneyPlace, {
        where: { id: own, companyId },
        select: { id: true, kind: true },
      });
      id =
        ownPlace?.kind === MoneyPlaceKind.CASH_DRAWER
          ? own
          : await this.mainPlaceId(manager, companyId);
    }
    const place = await manager.findOne(MoneyPlace, {
      where: { id, companyId },
      relations: ['user'],
    });
    // Kunlik yopish — faqat NAQD kassalar (bank va karta sanalmaydi).
    if (
      !place ||
      place.kind === MoneyPlaceKind.BANK ||
      place.kind === MoneyPlaceKind.CARD ||
      isMerchantPlace(place.kind)
    ) {
      throw new NotFoundException('Kassa topilmadi');
    }
    return place;
  }

  /** Shu kassani yopish va qayta ochish navbat bilan boradi. */
  private async lockPlace(manager: EntityManager, companyId: string, placeId: string) {
    await this.moneyPlaces.lockClose(manager, companyId, placeId);
  }

  private mainPlaceId(manager: EntityManager, companyId: string) {
    return this.resolver.singleton(manager, companyId, MoneyPlaceKind.CASH_DRAWER);
  }

  /** Kassaning shu kungi yozuvi; «Asosiy kassa» eski joysiz yozuvni ham oladi. */
  private async findRecord(
    manager: EntityManager,
    companyId: string,
    date: string,
    placeId: string,
    mainId: string,
    lock: boolean,
  ) {
    const qb = manager
      .createQueryBuilder(CashCloseRecord, 'r')
      .leftJoinAndSelect('r.closedBy', 'cb')
      .where('r.company_id = :companyId', { companyId })
      .andWhere('r.business_date = :date', { date })
      .andWhere(
        new Brackets((w) => {
          w.where('r.place_id = :placeId', { placeId });
          if (placeId === mainId) w.orWhere('r.place_id IS NULL');
        }),
      )
      .orderBy('r.place_id', 'ASC', 'NULLS LAST');
    if (lock) qb.setLock('pessimistic_write', undefined, ['r']);
    return qb.getOne();
  }

  /** Tanlash ro'yxati: ko'ra oladigan naqd kassalar (bank emas). */
  private async selectablePlaces(
    manager: EntityManager,
    companyId: string,
    user: AuthUser,
    shared: boolean,
  ) {
    const all = await manager.find(MoneyPlace, {
      where: { companyId },
      relations: ['user'],
      order: { createdAt: 'ASC' },
    });
    return all
      .filter(
        (p) =>
          // Faqat sexdagi kassalar: rahbar kassasi kunlik yopilmaydi.
          p.kind === MoneyPlaceKind.CASH_DRAWER &&
          !p.archivedAt &&
          canSeePlaceBalance(p, user),
      )
      .filter((p) => !p.userId || p.user?.isActive !== false)
      .map((p) => ({
        id: p.id,
        kind: p.kind,
        userId: p.userId,
        userName: placeUserName(p, shared),
        mine: p.userId === user.userId,
        canClose: canManagePlace(p, user) && !isCashierHeld(p, user),
      }));
  }

  private async loadPayments(manager: EntityManager, ids: string[]) {
    if (!ids.length) return [];
    const rows = await manager.find(Payment, {
      where: { id: In(ids) },
      relations: ['order', 'order.customer', 'recordedBy', 'confirmedBy', 'collectedBy'],
      order: { confirmedAt: 'DESC' },
    });
    return rows.map((p) => ({
      id: p.id,
      orderNumber: p.order?.orderNumber ?? null,
      customerName: p.order?.customer?.fullName ?? null,
      amount: Number(p.amount).toFixed(2),
      paymentMethod: p.paymentMethod,
      type: p.type,
      status: p.status,
      createdAt: p.createdAt,
      confirmedAt: p.confirmedAt,
      recordedByName: p.recordedBy?.fullName ?? null,
      confirmedByName: p.confirmedBy?.fullName ?? null,
      collectedByName: p.collectedBy?.fullName ?? null,
      fromStaff: isCollectedByStaff(p),
    }));
  }

  private async loadExpenses(manager: EntityManager, ids: string[]) {
    if (!ids.length) return [];
    const rows = await manager.find(Expense, {
      where: { id: In(ids) },
      relations: ['createdBy'],
      order: { spentAt: 'DESC' },
    });
    return rows.map((e) => ({
      id: e.id,
      amount: Number(e.amount).toFixed(2),
      category: e.category,
      note: e.note,
      spentAt: e.spentAt,
      createdByName: e.createdBy?.fullName ?? null,
    }));
  }

  private async loadSalary(manager: EntityManager, ids: string[]) {
    if (!ids.length) return [];
    const rows = await manager.find(EmployeePayment, {
      where: { id: In(ids) },
      relations: ['worker', 'recordedBy'],
      order: { paidAt: 'DESC' },
    });
    return rows.map((s) => ({
      id: s.id,
      amount: Number(s.amount).toFixed(2),
      type: s.type,
      paidAt: s.paidAt,
      note: s.note,
      workerName: s.worker?.fullName ?? '',
      recordedByName: s.recordedBy?.fullName ?? null,
    }));
  }

  private async loadTransfers(
    manager: EntityManager,
    ids: string[],
    placeId: string,
    shared: boolean,
  ) {
    if (!ids.length) return [];
    const rows = await manager.find(MoneyTransfer, {
      where: { id: In(ids) },
      relations: ['fromPlace', 'toPlace', 'fromPlace.user', 'toPlace.user', 'createdBy', 'resolvedBy'],
      order: { resolvedAt: 'DESC' },
    });
    return rows.map((t) => ({
      id: t.id,
      amount: Number(t.amount).toFixed(2),
      direction: t.toPlaceId === placeId ? ('in' as const) : ('out' as const),
      from: { id: t.fromPlaceId, kind: t.fromPlace.kind, name: t.fromPlace.name, userName: placeUserName(t.fromPlace, shared) },
      to: { id: t.toPlaceId, kind: t.toPlace.kind, name: t.toPlace.name, userName: placeUserName(t.toPlace, shared) },
      note: t.note,
      resolvedAt: t.resolvedAt,
      createdByName: t.createdBy?.fullName ?? null,
      resolvedByName: t.resolvedBy?.fullName ?? null,
    }));
  }

  /**
   * Korxona bo'yicha qoladigan qismlar: kunlik tushum (naqd/Click kartalari),
   * haydovchilarda hali topshirilmagan pul va tasdiqlanmagan naqd chiqim.
   */
  private async companyWide(companyId: string, range: { from: Date; to: Date }) {
    const paidAt = 'COALESCE(p.confirmed_at, p.created_at)';
    const [methodRows, pendingRows, pendingList] = await Promise.all([
      this.paymentRepo
        .createQueryBuilder('p')
        .select('p.payment_method', 'method')
        .addSelect('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'total')
        .addSelect('COUNT(*)', 'count')
        .where('p.company_id = :companyId', { companyId })
        .andWhere('p.status = :st', { st: PaymentStatus.COMPLETED })
        .andWhere(`${paidAt} BETWEEN :from AND :to`, range)
        .groupBy('p.payment_method')
        .getRawMany<{ method: string; total: string; count: string }>(),
      this.paymentRepo
        .createQueryBuilder('p')
        .select('p.payment_method', 'method')
        .addSelect('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'total')
        .addSelect('COUNT(*)', 'count')
        .where('p.company_id = :companyId', { companyId })
        .andWhere('p.status = :st', { st: PaymentStatus.PENDING })
        .groupBy('p.payment_method')
        .getRawMany<{ method: string; total: string; count: string }>(),
      this.paymentRepo
        .createQueryBuilder('p')
        .innerJoin('p.order', 'o')
        .leftJoin('o.customer', 'c')
        .leftJoin('p.collectedBy', 'cl')
        .select([
          'p.id AS id',
          'p.amount AS amount',
          'p.payment_method AS "paymentMethod"',
          'p.created_at AS "createdAt"',
          'o.order_number AS "orderNumber"',
          'c.full_name AS "customerName"',
          'cl.full_name AS "collectedByName"',
        ])
        .where('p.company_id = :companyId', { companyId })
        .andWhere('p.status = :st', { st: PaymentStatus.PENDING })
        .orderBy('p.created_at', 'ASC')
        .limit(100)
        .getRawMany<{
          id: string;
          amount: string;
          paymentMethod: string;
          createdAt: Date;
          orderNumber: number;
          customerName: string | null;
          collectedByName: string | null;
        }>(),
    ]);

    const incomeByMethod = { cash: '0.00', click: '0.00', rahmat: '0.00' };
    const incomeCountByMethod = { cash: 0, click: 0, rahmat: 0 };
    let totalIncome = 0;
    for (const r of methodRows) {
      totalIncome += Number(r.total);
      if (r.method in incomeByMethod) {
        incomeByMethod[r.method as 'cash' | 'click' | 'rahmat'] = Number(r.total).toFixed(2);
        incomeCountByMethod[r.method as 'cash' | 'click' | 'rahmat'] = Number(r.count);
      }
    }
    let pendingCount = 0;
    let pendingTotal = 0;
    const pendingByMethod = { cash: '0.00', click: '0.00', rahmat: '0.00' };
    for (const r of pendingRows) {
      pendingCount += Number(r.count);
      pendingTotal += Number(r.total);
      if (r.method in pendingByMethod) {
        pendingByMethod[r.method as 'cash' | 'click' | 'rahmat'] = Number(r.total).toFixed(2);
      }
    }
    return {
      incomeByMethod,
      incomeCountByMethod,
      totalIncome: totalIncome.toFixed(2),
      pending: { count: pendingCount, total: pendingTotal.toFixed(2), byMethod: pendingByMethod },
      pendingPayments: pendingList.map((p) => ({
        id: p.id,
        orderNumber: p.orderNumber,
        customerName: p.customerName,
        amount: Number(p.amount).toFixed(2),
        paymentMethod: p.paymentMethod,
        createdAt: p.createdAt,
        collectedByName: p.collectedByName,
      })),
    };
  }
}

/** `date` ustuni drayverdan satr yoki Date bo'lib kelishi mumkin. */
function dateKey(v: string | Date): string {
  return typeof v === 'string' ? v.slice(0, 10) : v.toISOString().slice(0, 10);
}

/** 2026-10-03 → 03.10.2026 (xato matni uchun). */
function uzDate(iso: string): string {
  return iso.split('-').reverse().join('.');
}
