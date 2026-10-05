import {
  BadRequestException,
  ForbiddenException,
  Injectable,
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
import { TenantService } from '../../common/services/tenant.service';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { CashCloseRecord } from '../../entities/cash-close-record.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { Expense } from '../../entities/expense.entity';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { MoneyPlace } from '../../entities/money-place.entity';
import { MoneyTransfer } from '../../entities/money-transfer.entity';
import { Payment } from '../../entities/payment.entity';
import { cashCloseOccurredAt, LedgerService } from '../ledger/ledger.service';
import { MoneyPlaceResolver } from '../ledger/money-place-resolver.service';
import { MoneyPlacesService } from '../ledger/money-places.service';
import { canManagePlace, canSeePlaceBalance, placeUserName } from '../ledger/money-place-rules';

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
    const companyId = this.tenantService.requireCompanyId();
    return this.dataSource.transaction((manager) =>
      this.build(manager, companyId, query, user),
    );
  }

  async save(input: SaveCashCloseInput, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const counted = Number(input.countedCash);
    if (!Number.isFinite(counted) || counted < 0) {
      throw new BadRequestException("Sanab topilgan summa noto'g'ri");
    }
    const handover = input.close ? Math.round(Number(input.handoverAmount ?? 0) * 100) / 100 : 0;
    if (handover > counted + 0.01) {
      throw new BadRequestException('Topshiriladigan summa sanalgan puldan ko‘p bo‘lishi mumkin emas');
    }
    const result = await this.dataSource.transaction(async (manager) => {
      const place = await this.resolvePlace(manager, companyId, input.placeId, user);
      if (!canManagePlace(place, user)) {
        throw new ForbiddenException(
          'Bu kassani faqat uning egasi yopadi — siz faqat ko‘ra olasiz',
        );
      }
      const main = await this.mainPlaceId(manager, companyId);
      // Ikki kishi bir vaqtda yopsa farq ikki marta yozilmasin.
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `cash_close:${companyId}:${input.date}:${place.id}`,
      ]);
      let record = await this.findRecord(manager, companyId, input.date, place.id, main, true);
      if (record?.closedAt) {
        throw new BadRequestException('Bu kun allaqachon yopilgan. Avval qayta oching.');
      }
      if (!record) {
        record = manager.create(CashCloseRecord, { companyId, businessDate: input.date });
      }
      record.placeId = place.id;
      record.countedCash = counted.toFixed(2);
      record.note = input.note?.trim() || null;

      if (input.close) {
        const snap = await this.build(manager, companyId, { date: input.date, placeId: place.id }, user);
        const expected = Number(snap.netCashExpected);
        record.expectedCash = expected.toFixed(2);
        record.openingBalance = snap.openingBalance;
        record.cashIn = snap.cashIn;
        record.expensesTotal = snap.expensesTotal;
        record.salaryPaid = snap.salaryPaid;
        record.difference = (counted - expected).toFixed(2);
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
      return { recordId: saved.id, placeId: place.id };
    });

    // Yopish va topshirish BITTA amal: farq yozilgach (kassa qoldig'i =
    // sanalgan pul) qolganini rahbarga topshiramiz. Oluvchi «Qabul qildim»
    // demaguncha pul shu kassada turadi — ikki tomonlama qoida o'zgarmaydi.
    if (handover > 0) {
      const to =
        input.handoverToPlaceId ??
        // Oluvchi tanlanmagan: yopayotgan rahbar bo'lsa — O'Z kassasi, aks
        // holda korxonaning asosiy (eng eski) rahbar kassasi.
        (user.role === UserRole.COMPANY_ADMIN
          ? await this.resolver.ownerCashFor(this.dataSource.manager, companyId, user.userId)
          : await this.resolver.defaultOwnerCash(this.dataSource.manager, companyId));
      if (to !== result.placeId) {
        const transfer = await this.moneyPlaces.create(
          {
            fromPlaceId: result.placeId,
            toPlaceId: to,
            amount: handover,
            note: `Kun yopildi: ${input.date}`,
          },
          user,
        );
        if (transfer) {
          await this.dataSource
            .getRepository(CashCloseRecord)
            .update({ id: result.recordId }, { handoverTransferId: transfer.id });
        }
      }
    }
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
    const companyId = this.tenantService.requireCompanyId();
    return this.dataSource.transaction(async (manager) => {
      const place = await this.resolvePlace(manager, companyId, placeId, user);
      const main = await this.mainPlaceId(manager, companyId);
      const record = await this.findRecord(manager, companyId, date, place.id, main, true);
      if (!record) throw new BadRequestException('Bu kun uchun yozuv topilmadi');
      if (!record.closedAt) throw new BadRequestException('Bu kun hali yopilmagan');
      record.closedAt = null;
      record.closedById = null;
      record.expectedCash = null;
      record.cashIn = null;
      record.expensesTotal = null;
      record.salaryPaid = null;
      record.difference = null;
      // Yopishda yaratilgan topshirish hali qabul qilinmagan bo'lsa — u ham
      // bekor bo'ladi (pul kassada qoladi). Qabul qilingani tegilmaydi.
      if (record.handoverTransferId) {
        await manager.update(
          MoneyTransfer,
          { id: record.handoverTransferId, status: MoneyTransferStatus.PENDING },
          {
            status: MoneyTransferStatus.CANCELLED,
            resolvedAt: new Date(),
            resolvedById: user.userId,
            resolveNote: 'Kun qayta ochildi',
          },
        );
        record.handoverTransferId = null;
      }
      await manager.save(CashCloseRecord, record);
      await this.ledgerService.reverseByRef(manager, LedgerRefType.CASH_CLOSE, record.id, {
        companyId,
        createdById: user.userId,
        occurredAt: cashCloseOccurredAt(date),
        entryType: LedgerEntryType.CASH_DIFFERENCE,
        note: 'Kassa qayta ochildi — farq bekor qilindi',
      });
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
    const other = rows
      .filter((r) => !isPay(r) && !isExp(r) && !isSal(r) && !isTr(r) && !isOwner(r))
      .reduce((s, r) => s + r.net, 0);
    const netCashExpected = opening + openingToday + rows.reduce((s, r) => s + r.net, 0);

    const shared = await this.resolver.sharedOwnerCash(manager, companyId);
    const ids = (pick: (r: (typeof rows)[number]) => boolean) =>
      rows.filter(pick).map((r) => r.refId).filter((x): x is string => !!x);

    const [payments, expenses, salaryPayments, transfers, record, companyWide, places] =
      await Promise.all([
        this.loadPayments(manager, ids(isPay)),
        this.loadExpenses(manager, ids(isExp)),
        this.loadSalary(manager, ids(isSal)),
        this.loadTransfers(manager, ids((r) => r.refType === LedgerRefType.MONEY_TRANSFER), place.id, shared),
        this.findRecord(manager, companyId, date, place.id, main, false),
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
      canClose: canManagePlace(place, user),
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
            countedCash: Number(record.countedCash).toFixed(2),
            openingBalance: record.openingBalance != null ? Number(record.openingBalance).toFixed(2) : null,
            expectedCash: record.expectedCash != null ? Number(record.expectedCash).toFixed(2) : null,
            cashIn: record.cashIn != null ? Number(record.cashIn).toFixed(2) : null,
            expensesTotal: record.expensesTotal != null ? Number(record.expensesTotal).toFixed(2) : null,
            salaryPaid: record.salaryPaid != null ? Number(record.salaryPaid).toFixed(2) : null,
            difference: record.difference != null ? Number(record.difference).toFixed(2) : null,
            note: record.note,
            closedAt: record.closedAt,
            closedByName: record.closedBy?.fullName ?? null,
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

  /** Tanlangan kassa; berilmasa — so'rovchining o'z kassasi. */
  private async resolvePlace(
    manager: EntityManager,
    companyId: string,
    placeId: string | undefined,
    user: AuthUser,
  ) {
    const id = placeId || (await this.resolver.placeForActor(manager, companyId, user.userId));
    const place = await manager.findOne(MoneyPlace, {
      where: { id, companyId },
      relations: ['user'],
    });
    // Kunlik yopish — faqat NAQD kassalar (bank va karta sanalmaydi).
    if (
      !place ||
      place.kind === MoneyPlaceKind.BANK ||
      place.kind === MoneyPlaceKind.CARD ||
      place.kind === MoneyPlaceKind.CLICK
    ) {
      throw new NotFoundException('Kassa topilmadi');
    }
    return place;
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
          p.kind !== MoneyPlaceKind.BANK &&
          p.kind !== MoneyPlaceKind.CARD &&
          p.kind !== MoneyPlaceKind.CLICK &&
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
        canClose: canManagePlace(p, user),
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
    const [methodRows, pendingRows, pendingList, pendingExpenseList] = await Promise.all([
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
      this.expenseRepo
        .createQueryBuilder('e')
        .leftJoin('e.createdBy', 'u')
        .select([
          'e.id AS id',
          'e.amount AS amount',
          'e.category AS category',
          'e.note AS note',
          'e.spent_at AS "spentAt"',
          'u.full_name AS "createdByName"',
        ])
        .where('e.company_id = :companyId', { companyId })
        .andWhere('e.status = :st', { st: ExpenseStatus.PENDING })
        .andWhere('e.category != :salary', { salary: ExpenseCategory.SALARY })
        .andWhere('(e.paid_by IS NULL OR e.paid_by = :companyCash)', {
          companyCash: ExpensePaidBy.COMPANY_CASH,
        })
        .andWhere('e.spent_at BETWEEN :from AND :to', range)
        .orderBy('e.spent_at', 'DESC')
        .limit(100)
        .getRawMany<{
          id: string;
          amount: string;
          category: string;
          note: string | null;
          spentAt: Date;
          createdByName: string | null;
        }>(),
    ]);

    const incomeByMethod = { cash: '0.00', click: '0.00' };
    const incomeCountByMethod = { cash: 0, click: 0 };
    let totalIncome = 0;
    for (const r of methodRows) {
      totalIncome += Number(r.total);
      if (r.method in incomeByMethod) {
        incomeByMethod[r.method as 'cash' | 'click'] = Number(r.total).toFixed(2);
        incomeCountByMethod[r.method as 'cash' | 'click'] = Number(r.count);
      }
    }
    let pendingCount = 0;
    let pendingTotal = 0;
    const pendingByMethod = { cash: '0.00', click: '0.00' };
    for (const r of pendingRows) {
      pendingCount += Number(r.count);
      pendingTotal += Number(r.total);
      if (r.method in pendingByMethod) {
        pendingByMethod[r.method as 'cash' | 'click'] = Number(r.total).toFixed(2);
      }
    }
    const pendingExpensesTotal = pendingExpenseList.reduce((s, e) => s + Number(e.amount), 0);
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
      pendingExpenses: {
        count: pendingExpenseList.length,
        total: pendingExpensesTotal.toFixed(2),
        items: pendingExpenseList.map((e) => ({
          id: e.id,
          amount: Number(e.amount).toFixed(2),
          category: e.category,
          note: e.note,
          spentAt: e.spentAt,
          createdByName: e.createdByName,
        })),
      },
    };
  }
}
